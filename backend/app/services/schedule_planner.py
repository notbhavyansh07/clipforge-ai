from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.app.models.clip import Clip
from backend.app.models.video import Video
from backend.app.models.channel import Channel
from backend.app.services.dedup_store import DedupStore, ist_date_offset, normalize_title
from backend.app.services.google_auth import youtube_access_token
from backend.app.services.youtube_channel import list_recent_channel_titles

SLOT_META = {
    1: {
        "creator_name": "CarryisLive",
        "target_time_ist": "13:30:00",
        "target_time_label": "1:30 PM IST (Lunch Break Surge)",
        "keywords": ["carry", "indian", "heist", "gta"],
    },
    2: {
        "creator_name": "IShowSpeed",
        "target_time_ist": "18:00:00",
        "target_time_label": "6:00 PM IST (Global Golden Hour)",
        "keywords": ["speed", "ronaldo", "stream"],
    },
    3: {
        "creator_name": "Internet Viral Radar",
        "target_time_ist": "21:30:00",
        "target_time_label": "9:30 PM IST (Late Night Global Viral Binge)",
        "keywords": ["trend", "viral", "beast", "challenge"],
    },
}


class SchedulePlannerService:
    @classmethod
    def ensure_lineup(cls, db: Session, force_refresh: bool = False) -> Dict[str, Any]:
        channel = db.query(Channel).filter(Channel.platform == "youtube").first()
        access_token = youtube_access_token(channel.refresh_token if channel else None)
        extra_titles = list_recent_channel_titles(access_token)
        today = ist_date_offset(0)
        tomorrow = ist_date_offset(1)
        today_slots = cls._fill_date(db, today, extra_titles, force_refresh=force_refresh)
        reserved = {
            "ids": {row.clip_id for row in DedupStore.slots_for_date(db, today)},
            "titles": {row.normalized_title for row in DedupStore.slots_for_date(db, today)},
            "sources": {row.source_youtube_id for row in DedupStore.slots_for_date(db, today) if row.source_youtube_id},
            "paths": {row.output_path for row in DedupStore.slots_for_date(db, today) if row.output_path},
        }
        tomorrow_slots = cls._fill_date(db, tomorrow, extra_titles, force_refresh=force_refresh, reserved=reserved)
        return {
            "today_iso": today,
            "tomorrow_iso": tomorrow,
            "slots": today_slots,
            "tomorrow_slots": tomorrow_slots,
        }

    @classmethod
    def _fill_date(
        cls,
        db: Session,
        slot_date: str,
        extra_titles: List[str],
        force_refresh: bool = False,
        reserved: Optional[Dict[str, set]] = None,
    ) -> List[Dict[str, Any]]:
        existing = {row.slot_number: row for row in DedupStore.slots_for_date(db, slot_date)}
        result = []
        used_ids = set()
        used_titles = set(normalize_title(t) for t in extra_titles)
        used_sources = set()
        used_paths = set()
        reserved = reserved or {}
        used_ids.update(reserved.get("ids", set()))
        used_titles.update(reserved.get("titles", set()))
        used_sources.update(reserved.get("sources", set()))
        used_paths.update(reserved.get("paths", set()))

        for row in existing.values():
            used_ids.add(row.clip_id)
            used_titles.add(row.normalized_title)
            if row.source_youtube_id:
                used_sources.add(row.source_youtube_id)
            if row.output_path:
                used_paths.add(row.output_path)

        for slot_number in (1, 2, 3):
            current = existing.get(slot_number)
            if current and current.status in ("published", "publishing"):
                clip = db.query(Clip).filter(Clip.id == current.clip_id).first()
                result.append(cls._serialize_slot(slot_number, slot_date, current, clip))
                continue
            if current and not force_refresh and current.status != "skipped":
                clip = db.query(Clip).filter(Clip.id == current.clip_id).first()
                if current.status in ("published", "publishing"):
                    result.append(cls._serialize_slot(slot_number, slot_date, current, clip))
                    continue
                video = db.query(Video).filter(Video.id == clip.video_id).first() if clip else None
                source_id = clip.source_youtube_id if clip else None
                conflicts_reserved = bool(
                    clip and (
                        clip.id in reserved.get("ids", set())
                        or normalize_title(clip.title) in reserved.get("titles", set())
                        or (source_id and source_id in reserved.get("sources", set()))
                        or (clip.output_path and clip.output_path in reserved.get("paths", set()))
                    )
                )
                if clip and not conflicts_reserved and clip.status == "rendered" and clip.output_path and video and video.has_permission:
                    result.append(cls._serialize_slot(slot_number, slot_date, current, clip))
                    continue
                current.status = "skipped"
                db.commit()

            clip = cls._pick_clip(db, slot_number, used_ids, used_titles, used_sources, used_paths, extra_titles)
            if not clip:
                result.append(cls._empty_slot(slot_number, slot_date))
                continue

            video = db.query(Video).filter(Video.id == clip.video_id).first()
            row = DedupStore.upsert_slot(
                db,
                clip_id=clip.id,
                source_youtube_id=clip.source_youtube_id or (video.source_youtube_id if video else None),
                title=clip.title,
                mp4_hash=clip.mp4_hash,
                output_path=clip.output_path,
                slot_date_ist=slot_date,
                slot_number=slot_number,
                creator_name=(video.creator_name if video else None) or SLOT_META[slot_number]["creator_name"],
                status="scheduled",
            )
            used_ids.add(clip.id)
            used_titles.add(normalize_title(clip.title))
            if clip.source_youtube_id:
                used_sources.add(clip.source_youtube_id)
            if clip.output_path:
                used_paths.add(clip.output_path)
            result.append(cls._serialize_slot(slot_number, slot_date, row, clip))
        return result

    @classmethod
    def _pick_clip(
        cls,
        db: Session,
        slot_number: int,
        used_ids,
        used_titles,
        used_sources,
        used_paths,
        extra_titles: List[str],
    ) -> Optional[Clip]:
        keywords = SLOT_META[slot_number]["keywords"]
        clips = (
            db.query(Clip)
            .join(Video, Clip.video_id == Video.id)
            .filter(Clip.status == "rendered", Clip.output_path.isnot(None), Video.has_permission.is_(True))
            .order_by(Clip.virality_score.desc())
            .limit(80)
            .all()
        )
        ranked = []
        for clip in clips:
            haystack = f"{clip.title} {clip.hook_text} {clip.location or ''} {' '.join(clip.tags or [])}".lower()
            boost = 20 if any(k in haystack for k in keywords) else 0
            ranked.append((clip.virality_score + boost, clip))
        ranked.sort(key=lambda item: item[0], reverse=True)

        for _, clip in ranked:
            title_n = normalize_title(clip.title)
            if clip.id in used_ids:
                continue
            if clip.output_path and clip.output_path in used_paths:
                continue
            if clip.source_youtube_id and clip.source_youtube_id in used_sources:
                continue
            if any(title_n == t or (len(title_n) > 12 and title_n in t) for t in used_titles):
                continue
            if DedupStore.is_duplicate(
                db,
                clip_id=clip.id,
                source_youtube_id=clip.source_youtube_id,
                title=clip.title,
                mp4_hash=clip.mp4_hash,
                output_path=clip.output_path,
                extra_titles=extra_titles,
            ):
                continue
            return clip
        return None

    @staticmethod
    def _clip_dict(clip: Optional[Clip]) -> Optional[Dict[str, Any]]:
        if not clip:
            return None
        return {
            "id": clip.id,
            "video_id": clip.video_id,
            "title": clip.title,
            "hook_text": clip.hook_text,
            "description": clip.description,
            "start_time": clip.start_time,
            "end_time": clip.end_time,
            "duration": clip.duration,
            "virality_score": clip.virality_score,
            "score_breakdown": clip.score_breakdown,
            "virality_reason": clip.virality_reason,
            "status": clip.status,
            "output_path": clip.output_path,
            "thumbnail_path": clip.thumbnail_path,
            "public_url": getattr(clip, "public_url", None),
            "source_youtube_id": getattr(clip, "source_youtube_id", None),
            "mp4_hash": getattr(clip, "mp4_hash", None),
            "tags": clip.tags or [],
            "youtube_video_id": clip.youtube_video_id,
            "created_at": clip.created_at.isoformat() if clip.created_at else None,
        }

    @classmethod
    def _serialize_slot(cls, slot_number: int, slot_date: str, row, clip: Optional[Clip]) -> Dict[str, Any]:
        meta = SLOT_META[slot_number]
        return {
            "slot_number": slot_number,
            "target_date": slot_date,
            "target_time_ist": meta["target_time_ist"],
            "target_time_label": meta["target_time_label"],
            "creator_name": row.creator_name or meta["creator_name"],
            "status": row.status,
            "clip": cls._clip_dict(clip),
            "clip_id": row.clip_id,
            "video_id": clip.video_id if clip else "",
            "source_youtube_id": row.source_youtube_id,
            "youtube_video_id": row.uploaded_youtube_id,
            "youtube_url": f"https://youtube.com/shorts/{row.uploaded_youtube_id}" if row.uploaded_youtube_id else "",
            "peak_strategy": (clip.virality_reason if clip else None) or "Fresh high-velocity trending Short",
        }

    @staticmethod
    def _empty_slot(slot_number: int, slot_date: str) -> Dict[str, Any]:
        meta = SLOT_META[slot_number]
        return {
            "slot_number": slot_number,
            "target_date": slot_date,
            "target_time_ist": meta["target_time_ist"],
            "target_time_label": meta["target_time_label"],
            "creator_name": meta["creator_name"],
            "status": "queued",
            "clip": None,
            "clip_id": None,
            "peak_strategy": "Waiting for discovery worker to render a fresh Short",
        }
