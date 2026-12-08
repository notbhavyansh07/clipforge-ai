from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.models.clip import Clip
from backend.app.models.video import Video
from backend.app.models.pipeline import TrendSource, ScheduledSlot
from backend.app.services.trend_discovery import TrendDiscoveryService
from backend.app.services.clip_pipeline import ClipPipelineService
from backend.app.services.schedule_planner import SchedulePlannerService
from backend.app.services.dedup_store import DedupStore, ist_date_offset
from backend.app.tasks.clip_pipeline_tasks import process_trending_queue, discover_trending_sources

router = APIRouter(prefix="/trends", tags=["Viral Trend Discovery"])


class AssignSlotRequest(BaseModel):
    clip_id: str
    slot_date_ist: Optional[str] = None
    slot_number: int
    is_tomorrow: bool = False


class RightsConfirmationRequest(BaseModel):
    confirm_ownership_or_license: bool = False


def _clip_digest(clip: Clip, video: Optional[Video], slot: Optional[ScheduledSlot] = None) -> dict:
    thumbnail_url = clip.thumbnail_path or f"/api/v1/clips/{clip.id}/thumbnail"
    if thumbnail_url.startswith("/static/"):
        thumbnail_url = f"/api/v1/clips/{clip.id}/thumbnail"
    preview_url = clip.public_url or (f"/api/v1/clips/{clip.id}/stream" if clip.output_path else None)
    if preview_url and preview_url.startswith("/static/"):
        preview_url = f"/api/v1/clips/{clip.id}/stream"
    return {
        "clip_id": clip.id,
        "title": clip.title,
        "hook_text": clip.hook_text,
        "source_creator": (video.creator_name if video else None) or clip.location or "Creator",
        "source_youtube_id": clip.source_youtube_id or (video.source_youtube_id if video else None),
        "virality_score": clip.virality_score,
        "thumbnail": thumbnail_url,
        "preview_mp4_url": preview_url,
        "output_path": clip.output_path,
        "duration": clip.duration,
        "status": clip.status,
        "assigned_slot": {
            "slot_date_ist": slot.slot_date_ist,
            "slot_number": slot.slot_number,
            "status": slot.status,
        } if slot else None,
    }


@router.get("/discover")
def discover_trends(db: Session = Depends(get_db)):
    rows = db.query(TrendSource).order_by(TrendSource.virality_score.desc()).limit(24).all()
    return {
        "success": True,
        "source": "persistent_database",
        "count": len(rows),
        "videos": [TrendDiscoveryService.serialize(row) for row in rows],
    }


@router.post("/discover")
def trigger_discover():
    try:
        job = discover_trending_sources.delay()
        return {"success": True, "worker": "queued", "task_id": job.id}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Trend worker unavailable: {exc}")


@router.post("/{source_id}/confirm-rights")
def confirm_source_rights(
    source_id: str,
    payload: RightsConfirmationRequest,
    db: Session = Depends(get_db),
):
    if not payload.confirm_ownership_or_license:
        raise HTTPException(status_code=400, detail="Confirm that you own this content or have a license/authorization before processing it.")
    source = db.query(TrendSource).filter(TrendSource.id == source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Trend source not found")
    if source.status in ("processing", "clipped"):
        return {"success": True, "status": source.status, "message": "Source has already entered processing."}
    source.rights_confirmed = True
    source.status = "queued"
    db.commit()
    try:
        job = process_trending_queue.delay(1)
        return {"success": True, "status": "queued", "task_id": job.id}
    except Exception as exc:
        return {"success": True, "status": "queued", "worker_dispatched": False, "error": str(exc)}


@router.get("/digest")
def trending_digest(db: Session = Depends(get_db)):
    lineup = SchedulePlannerService.ensure_lineup(db)
    clips = (
        db.query(Clip)
        .filter(Clip.status.in_(["rendered", "scheduled", "published"]))
        .order_by(Clip.created_at.desc())
        .limit(24)
        .all()
    )
    slots = db.query(ScheduledSlot).all()
    slot_by_clip = {s.clip_id: s for s in slots}
    videos = {v.id: v for v in db.query(Video).all()}
    items = [_clip_digest(clip, videos.get(clip.video_id), slot_by_clip.get(clip.id)) for clip in clips]
    return {
        "success": True,
        "count": len(items),
        "clips": items,
        "schedule": lineup,
    }


@router.post("/digest/assign")
def assign_digest_slot(payload: AssignSlotRequest, db: Session = Depends(get_db)):
    clip = db.query(Clip).filter(Clip.id == payload.clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")
    video = db.query(Video).filter(Video.id == clip.video_id).first()
    slot_date = payload.slot_date_ist or ist_date_offset(1 if payload.is_tomorrow else 0)
    if DedupStore.is_duplicate(
        db,
        clip_id=clip.id,
        source_youtube_id=clip.source_youtube_id or (video.source_youtube_id if video else None),
        title=clip.title,
        mp4_hash=clip.mp4_hash,
        output_path=clip.output_path,
    ):
        # Allow replacing the same slot, but not colliding with a different date/slot
        existing = (
            db.query(ScheduledSlot)
            .filter(ScheduledSlot.clip_id == clip.id, ScheduledSlot.slot_date_ist == slot_date, ScheduledSlot.slot_number == payload.slot_number)
            .first()
        )
        if not existing:
            conflict = (
                db.query(ScheduledSlot)
                .filter(ScheduledSlot.clip_id == clip.id)
                .first()
            )
            if conflict and (conflict.slot_date_ist != slot_date or conflict.slot_number != payload.slot_number):
                raise HTTPException(status_code=409, detail="Clip already assigned to another slot")
    row = DedupStore.upsert_slot(
        db,
        clip_id=clip.id,
        source_youtube_id=clip.source_youtube_id or (video.source_youtube_id if video else None),
        title=clip.title,
        mp4_hash=clip.mp4_hash,
        output_path=clip.output_path,
        slot_date_ist=slot_date,
        slot_number=payload.slot_number,
        creator_name=video.creator_name if video else None,
    )
    return {"success": True, "slot": {"slot_date_ist": row.slot_date_ist, "slot_number": row.slot_number, "clip_id": row.clip_id}}
