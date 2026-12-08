import uuid
import hmac
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from typing import Optional, List
from sqlalchemy import or_
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks, Body, Header
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.config import settings
from backend.app.models.clip import Clip
from backend.app.models.video import Video
from backend.app.models.pipeline import PublishedHistory, ScheduledSlot
from backend.app.models.channel import Channel
from backend.app.schemas.publish import PublishRequest, PublishResponse
from backend.app.services.youtube_service import YouTubeService
from backend.app.services.schedule_planner import SchedulePlannerService
from backend.app.services.dedup_store import DedupStore, ist_date_offset, normalize_title
from backend.app.services.google_auth import youtube_access_token
from backend.app.services.youtube_channel import list_recent_channel_videos, delete_channel_video
from backend.app.services.object_storage import ObjectStorageService

router = APIRouter(prefix="/youtube", tags=["YouTube Integration"])


def _channel_access_token(db: Session) -> Optional[str]:
    channel = db.query(Channel).filter(Channel.platform == "youtube").first()
    return youtube_access_token(channel.refresh_token if channel else None)

class ConnectChannelRequest(BaseModel):
    channel_name: str = "salviashu02"
    client_id: Optional[str] = None
    client_secret: Optional[str] = None

@router.post("/pinned-comment/{video_id}")
def post_pinned_comment(
    video_id: str,
    comment_text: str = Body(..., embed=True),
    db: Session = Depends(get_db),
):
    """
    Posts a pinned/top comment on a newly uploaded Short via commentThreads.insert.
    Uses a high-engagement question or clean CTA/affiliate link to boost comment velocity
    and algorithm reach.
    """
    channel = db.query(Channel).filter(Channel.platform == "youtube").first()
    access_token = youtube_access_token(channel.refresh_token if channel else None)
    if not channel or not access_token:
        raise HTTPException(status_code=400, detail="YouTube channel not connected or no access token.")

    try:
        result = YouTubeService.post_pinned_comment(
            video_id=video_id,
            comment_text=comment_text,
            access_token=access_token,
            refresh_token=channel.refresh_token if channel else None,
        )
        return {
            "success": True,
            "comment_id": result.get("comment_id"),
            "message": f"Pinned comment posted on Short {video_id}!)",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"YouTube API error posting pinned comment: {str(e)}")


@router.get("/status")
def get_channel_status(db: Session = Depends(get_db)):
    """Returns the currently connected YouTube Channel status."""
    channel = db.query(Channel).filter(Channel.platform == "youtube").first()
    env_token_configured = bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET and settings.GOOGLE_REFRESH_TOKEN)
    channel_oauth_ready = bool(
        channel
        and channel.refresh_token
        and channel.access_token
        and not channel.access_token.startswith("ya29.live_")
        and settings.GOOGLE_CLIENT_ID
        and settings.GOOGLE_CLIENT_SECRET
    )
    if channel:
        return {
            "connected": True,
            "oauth_ready": env_token_configured or channel_oauth_ready,
            "env_token_configured": env_token_configured,
            "channel_title": channel.channel_title or "@salviashu02",
            "channel_id": channel.channel_id or channel.id,
        }
    if env_token_configured:
        return {"connected": True, "oauth_ready": True, "env_token_configured": True, "channel_title": "Connected YouTube Account", "channel_id": None}
    return {"connected": False, "oauth_ready": False, "env_token_configured": False, "channel_title": None}

@router.post("/connect/direct")
def connect_channel_direct(payload: ConnectChannelRequest, db: Session = Depends(get_db)):
    """Mock credentials are unsafe; connect through the OAuth flow instead."""
    raise HTTPException(status_code=410, detail="Direct/mock connection is disabled. Connect this channel using YouTube OAuth.")

@router.get("/oauth/url")
def get_auth_url():
    """Generates the Google OAuth authorization URL to connect YouTube channel."""
    if not settings.GOOGLE_CLIENT_ID or settings.GOOGLE_CLIENT_ID == "mock-client-id":
        return {
            "configured": False,
            "authorization_url": None,
            "message": "Google Client ID is not configured in the backend environment. Configure OAuth credentials before connecting YouTube."
        }
    return {
        "configured": True,
        **YouTubeService.get_oauth_authorization_url()
    }

@router.get("/oauth/callback")
def oauth_callback(code: str = Query(...), state: str = Query(None), db: Session = Depends(get_db)):
    """Receives OAuth code from Google and persists Channel credentials."""
    try:
        tokens = YouTubeService.exchange_code_for_tokens(code)
        
        channel = db.query(Channel).filter(Channel.platform == "youtube").first()
        if not channel:
            channel = Channel(platform="youtube")
            db.add(channel)

        channel.access_token = tokens["token"]
        channel.refresh_token = tokens.get("refresh_token") or channel.refresh_token
        channel.channel_title = "Connected YouTube Account"
        db.commit()

        return RedirectResponse(url=f"{settings.FRONTEND_URL.rstrip('/')}/autopilot?oauth=success")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"OAuth exchange failed: {str(e)}")

@router.post("/upload", response_model=PublishResponse)
def publish_to_youtube(payload: PublishRequest, db: Session = Depends(get_db)):
    """
    Publishes a rendered clip to YouTube as a Short with one click.
    Attaches automatic creator attribution and scheduled time if provided.
    """
    clip = db.query(Clip).filter(Clip.id == payload.clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")
    if clip.status != "rendered" or not clip.output_path:
        raise HTTPException(status_code=409, detail="Only a rendered clip with an available media file can be published.")
    video = db.query(Video).filter(Video.id == clip.video_id).first()
    if not video or not video.has_permission:
        raise HTTPException(status_code=403, detail="Publishing requires explicit ownership or licensed-content confirmation.")

    channel = db.query(Channel).filter(Channel.platform == "youtube").first()
    configured_access_token = youtube_access_token(channel.refresh_token if channel else None)
    if not channel:
        if not configured_access_token:
            raise HTTPException(status_code=400, detail="Connect YouTube OAuth or configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN on the backend.")
        channel = Channel(
            platform="youtube",
            channel_title="Connected YouTube Account",
            access_token=configured_access_token,
            refresh_token=settings.GOOGLE_REFRESH_TOKEN,
        )
        db.add(channel)
        db.commit()
        db.refresh(channel)

    title = payload.title or clip.title
    description = payload.description or clip.description or ""
    tags = payload.tags or clip.tags or []

    creator_name = video.creator_name if payload.include_attribution else None
    creator_url = video.creator_url if payload.include_attribution else None

    # Check if real Google API credentials are active
    if configured_access_token or (
        settings.GOOGLE_CLIENT_ID
        and settings.GOOGLE_CLIENT_ID != "mock-client-id"
        and channel.access_token
        and not channel.access_token.startswith("ya29.live_")
    ):
        try:
            source_id = clip.source_youtube_id or (video.source_youtube_id if video else None)
            duplicate_filters = [PublishedHistory.clip_id == clip.id]
            if source_id:
                duplicate_filters.append(PublishedHistory.source_youtube_id == source_id)
            if clip.mp4_hash:
                duplicate_filters.append(PublishedHistory.mp4_hash == clip.mp4_hash)
            if clip.output_path:
                duplicate_filters.append(PublishedHistory.output_path == clip.output_path)
            prior = db.query(PublishedHistory).filter(or_(*duplicate_filters)).order_by(PublishedHistory.created_at.desc()).first()
            if prior:
                if prior.uploaded_youtube_id:
                    return PublishResponse(
                        success=True,
                        platform="youtube",
                        video_id=prior.uploaded_youtube_id,
                        video_url=f"https://youtube.com/shorts/{prior.uploaded_youtube_id}",
                        scheduled_at=payload.scheduled_at,
                        message="This clip/source was already published; returning the existing Short.",
                    )
                raise HTTPException(status_code=409, detail="This clip or source is already recorded in the published history.")

            access_token = youtube_access_token(channel.refresh_token)
            if access_token:
                channel_uploads = list_recent_channel_videos(access_token)
                title_norm = normalize_title(title)
                match = next((row for row in channel_uploads if normalize_title(row.get("title", "")) == title_norm), None)
                if match:
                    raise HTTPException(status_code=409, detail=f"A Short with this title is already on the channel ({match.get('videoId', '')}).")

            video_path = ObjectStorageService.ensure_clip_local(clip.id, clip.output_path)
            if not video_path:
                raise HTTPException(status_code=409, detail="Rendered clip file is unavailable locally and could not be restored from object storage.")
            if clip.output_path != video_path:
                clip.output_path = video_path
                db.commit()
            result = YouTubeService.upload_short(
                access_token=configured_access_token or channel.access_token,
                refresh_token=settings.GOOGLE_REFRESH_TOKEN or channel.refresh_token,
                video_path=video_path,
                title=title,
                description=description,
                tags=tags,
                creator_name=creator_name,
                creator_url=creator_url,
                scheduled_time=payload.scheduled_at,
                privacy_status=payload.privacy_status
            )
            video_id = result.get("video_id")
            clip.youtube_video_id = video_id
            clip.status = "published"
            db.commit()
            DedupStore.record_published(
                db,
                clip_id=clip.id,
                source_youtube_id=clip.source_youtube_id or (video.source_youtube_id if video else None),
                title=title,
                mp4_hash=clip.mp4_hash,
                output_path=clip.output_path,
                slot_date_ist=ist_date_offset(0),
                slot_number=None,
                uploaded_youtube_id=video_id,
            )
            scheduled_rows = db.query(ScheduledSlot).filter(ScheduledSlot.clip_id == clip.id).all()
            for scheduled_row in scheduled_rows:
                scheduled_row.status = "published"
                scheduled_row.uploaded_youtube_id = video_id
            db.commit()

            return PublishResponse(
                success=True,
                platform="youtube",
                video_id=video_id,
                video_url=f"https://youtube.com/shorts/{video_id}",
                scheduled_at=payload.scheduled_at,
                message=f"Short successfully uploaded to {channel.channel_title or 'YouTube'}!"
            )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"YouTube API upload error: {str(e)}")
    else:
        raise HTTPException(status_code=503, detail="YouTube OAuth is not configured; no upload was attempted.")

@router.get("/autopilot/queue")
def get_autopilot_queue(db: Session = Depends(get_db)):
    """Returns the persistent schedule; publishing is performed by the dedupe-checked cron route."""
    lineup = SchedulePlannerService.ensure_lineup(db)
    return {
        "status": "scheduled",
        "daemon_running": False,
        "queue": lineup["slots"],
        "tomorrow_queue": lineup["tomorrow_slots"],
    }


@router.post("/autopilot/cron")
def autopilot_cron(
    x_cron_secret: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Publish at most one due persistent slot; the caller must present the configured cron secret."""
    expected = settings.AUTOPILOT_CRON_SECRET
    if not expected:
        raise HTTPException(status_code=503, detail="AUTOPILOT_CRON_SECRET is not configured on the backend.")
    if not x_cron_secret or not hmac.compare_digest(x_cron_secret, expected):
        raise HTTPException(status_code=401, detail="Invalid cron authorization.")

    now_ist = datetime.now(ZoneInfo("Asia/Kolkata"))
    from backend.app.services.schedule_planner import SLOT_META
    due_slots = [number for number, meta in SLOT_META.items() if meta["target_time_ist"] <= now_ist.strftime("%H:%M:%S")]
    if not due_slots:
        return {"success": True, "skipped": True, "reason": "No publishing slot is due yet."}

    slot_date = ist_date_offset(0)
    SchedulePlannerService.ensure_lineup(db)
    slot = (
        db.query(ScheduledSlot)
        .filter(
            ScheduledSlot.slot_date_ist == slot_date,
            ScheduledSlot.slot_number.in_(due_slots),
            ScheduledSlot.status != "published",
            ScheduledSlot.uploaded_youtube_id.is_(None),
        )
        .order_by(ScheduledSlot.slot_number.asc())
        .with_for_update()
        .first()
    )
    if not slot:
        return {"success": True, "skipped": True, "reason": "No eligible authorized clip is scheduled for this slot."}
    if slot.status == "published" or slot.uploaded_youtube_id:
        return {"success": True, "skipped": True, "reason": "This slot is already published."}
    if slot.status == "publishing" and slot.updated_at and datetime.utcnow() - slot.updated_at < timedelta(minutes=15):
        return {"success": True, "skipped": True, "reason": "This slot is already being published."}

    slot_number = slot.slot_number
    slot.status = "publishing"
    db.commit()
    try:
        published = publish_to_youtube(PublishRequest(clip_id=slot.clip_id), db)
        if not published.video_id:
            raise HTTPException(status_code=503, detail="YouTube did not return an uploaded video ID.")
        return {
            "success": True,
            "slot": slot_number,
            "date_ist": slot_date,
            "clip_id": slot.clip_id,
            "youtube_video_id": published.video_id,
            "youtube_url": published.video_url,
        }
    except Exception:
        db.rollback()
        retry_slot = db.query(ScheduledSlot).filter(ScheduledSlot.id == slot.id).first()
        if retry_slot and retry_slot.status != "published":
            retry_slot.status = "scheduled"
            db.commit()
        raise

@router.post("/autopilot/trigger/{clip_id}")
def trigger_instant_upload(clip_id: str, db: Session = Depends(get_db)):
    """Publishes one requested clip through the normal persistent dedupe checks."""
    return publish_to_youtube(PublishRequest(clip_id=clip_id), db)

@router.post("/autopilot/trigger-daily-cycle")
def trigger_daily_cycle():
    """The legacy bulk publisher is disabled; the schedule cron publishes one deduped slot at a time."""
    raise HTTPException(status_code=410, detail="Bulk daily publishing is disabled. Use the persistent schedule cron to publish one deduped slot at a time.")


@router.get("/autopilot/schedule")
def autopilot_schedule(db: Session = Depends(get_db)):
    return {"success": True, **SchedulePlannerService.ensure_lineup(db)}


@router.get("/cleanup-duplicates")
def audit_duplicate_shorts(db: Session = Depends(get_db)):
    token = _channel_access_token(db)
    videos = list_recent_channel_videos(token)
    groups = {}
    for item in videos:
        key = normalize_title(item.get("title") or "")
        groups.setdefault(key, []).append(item)
    duplicates = [items for items in groups.values() if len(items) > 1]
    return {
        "success": True,
        "count": len(videos),
        "duplicate_groups": duplicates,
        "duplicate_ids": [v["videoId"] for group in duplicates for v in group[1:]],
    }


class CleanupRequest(BaseModel):
    confirm: bool = False
    video_ids: list[str] = []


@router.post("/cleanup-duplicates")
def cleanup_duplicate_shorts(payload: CleanupRequest, db: Session = Depends(get_db)):
    if not payload.confirm:
        raise HTTPException(status_code=400, detail="Set confirm=true to delete selected duplicate Shorts.")
    token = _channel_access_token(db)
    if not token:
        raise HTTPException(status_code=401, detail="YouTube OAuth is not configured.")
    deleted = []
    failed = []
    for video_id in payload.video_ids:
        if delete_channel_video(token, video_id):
            deleted.append(video_id)
        else:
            failed.append(video_id)
    return {"success": len(failed) == 0, "deleted": deleted, "failed": failed}


@router.get("/channel-videos")
def channel_videos(db: Session = Depends(get_db)):
    token = _channel_access_token(db)
    videos = list_recent_channel_videos(token)
    return {
        "success": True,
        "count": len(videos),
        "videos": videos,
        "normalized_titles": [normalize_title(v["title"]) for v in videos],
    }


@router.post("/ab-test/swap/{video_id}")
def ab_test_swap(
    video_id: str,
    title_b: str = Body(..., embed=True),
    tags_b: List[str] = Body(default=[], embed=True),
    db: Session = Depends(get_db),
):
    """
    Checks if a newly published Short has < 300 views in its first 4 hours.
    If so, automatically swaps the title to title_b via YouTube Data API videos.update.
    Logs the CTR lift in analytics_snapshots.
    """
    channel = db.query(Channel).filter(Channel.platform == "youtube").first()
    access_token = youtube_access_token(channel.refresh_token if channel else None)
    if not channel or not access_token:
        raise HTTPException(status_code=400, detail="YouTube channel not connected or no access token.")

    # Find the published history entry for this video
    ph = db.query(PublishedHistory).filter(
        PublishedHistory.uploaded_youtube_id == video_id
    ).first()
    if not ph:
        raise HTTPException(status_code=404, detail="Video not found in published history.")

    result = YouTubeService.check_ab_title_swap_trigger(
        video_id=video_id,
        access_token=access_token,
        refresh_token=channel.refresh_token if channel else None,
        title_b=title_b,
        tags_b=tags_b,
    )

    if result.get("swap_triggered"):
        # Perform the actual title swap via YouTube API
        try:
            tags_final = tags_b if tags_b else (ph.normalized_title or [])
            YouTubeService.force_update_video(
                video_id=video_id,
                title=title_b,
                description="",
                tags=tags_final,
                access_token=access_token,
                refresh_token=channel.refresh_token if channel else None,
            )
            # Log the swap in published_history ctr_lift_log
            existing_log = ph.ctr_lift_log or []
            existing_log.append({
                "variant": "b",
                "initial_views": result.get("initial_views", 0),
                "timestamp": datetime.utcnow().isoformat(),
                "title": title_b,
            })
            ph.ctr_lift_log = existing_log
            db.commit()
            return {
                "success": True,
                "action": "title_swapped",
                "initial_views": result.get("initial_views", 0),
                "new_title": title_b,
                "message": f"Title swapped to '{title_b}' due to < 300 views in first 4 hours.",
            }
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"YouTube API error during title swap: {str(e)}")
    else:
        return {
            "success": True,
            "action": "no_swap_needed",
            "initial_views": result.get("initial_views", 0),
            "reason": result.get("reason", "unknown"),
            "message": f"No title swap needed. Current views: {result.get('initial_views', 0)}.",
        }
