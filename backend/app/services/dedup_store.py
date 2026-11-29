import re
from datetime import datetime, timedelta, timezone
from typing import Iterable, List, Optional, Set
from sqlalchemy.orm import Session

from backend.app.models.pipeline import PublishedHistory, ScheduledSlot

IST = timezone(timedelta(hours=5, minutes=30))


def normalize_title(title: str) -> str:
    text = (title or "").lower()
    text = re.sub(r"#shorts?", "", text)
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def ist_date_offset(days: int = 0) -> str:
    now = datetime.now(IST)
    target = now + timedelta(days=days)
    return target.strftime("%Y-%m-%d")


class DedupStore:
    @staticmethod
    def used_keys(db: Session, extra_titles: Optional[Iterable[str]] = None) -> dict:
        history = db.query(PublishedHistory).all()
        slots = db.query(ScheduledSlot).all()
        titles: Set[str] = set()
        sources: Set[str] = set()
        hashes: Set[str] = set()
        paths: Set[str] = set()
        clip_ids: Set[str] = set()
        for row in list(history) + list(slots):
            if row.normalized_title:
                titles.add(row.normalized_title)
            if row.source_youtube_id:
                sources.add(row.source_youtube_id)
            if row.mp4_hash:
                hashes.add(row.mp4_hash)
            if row.output_path:
                paths.add(row.output_path)
            if row.clip_id:
                clip_ids.add(row.clip_id)
        for title in extra_titles or []:
            if title:
                titles.add(normalize_title(title))
        return {
            "titles": titles,
            "sources": sources,
            "hashes": hashes,
            "paths": paths,
            "clip_ids": clip_ids,
        }

    @classmethod
    def is_duplicate(
        cls,
        db: Session,
        *,
        clip_id: Optional[str] = None,
        source_youtube_id: Optional[str] = None,
        title: Optional[str] = None,
        mp4_hash: Optional[str] = None,
        output_path: Optional[str] = None,
        extra_titles: Optional[Iterable[str]] = None,
    ) -> bool:
        used = cls.used_keys(db, extra_titles)
        if clip_id and clip_id in used["clip_ids"]:
            return True
        if source_youtube_id and source_youtube_id in used["sources"]:
            return True
        if mp4_hash and mp4_hash in used["hashes"]:
            return True
        if output_path and output_path in used["paths"]:
            return True
        norm = normalize_title(title or "")
        if not norm:
            return False
        for existing in used["titles"]:
            if existing == norm or (len(norm) > 12 and (norm in existing or existing in norm)):
                return True
        return False

    @staticmethod
    def record_published(
        db: Session,
        *,
        clip_id: str,
        source_youtube_id: Optional[str],
        title: str,
        mp4_hash: Optional[str],
        output_path: Optional[str],
        slot_date_ist: Optional[str],
        slot_number: Optional[int],
        uploaded_youtube_id: Optional[str],
    ) -> PublishedHistory:
        row = PublishedHistory(
            clip_id=clip_id,
            source_youtube_id=source_youtube_id,
            normalized_title=normalize_title(title),
            mp4_hash=mp4_hash,
            output_path=output_path,
            slot_date_ist=slot_date_ist,
            slot_number=slot_number,
            uploaded_youtube_id=uploaded_youtube_id,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row

    @staticmethod
    def upsert_slot(
        db: Session,
        *,
        clip_id: str,
        source_youtube_id: Optional[str],
        title: str,
        mp4_hash: Optional[str],
        output_path: Optional[str],
        slot_date_ist: str,
        slot_number: int,
        creator_name: Optional[str] = None,
        status: str = "scheduled",
        uploaded_youtube_id: Optional[str] = None,
    ) -> ScheduledSlot:
        existing = (
            db.query(ScheduledSlot)
            .filter(ScheduledSlot.slot_date_ist == slot_date_ist, ScheduledSlot.slot_number == slot_number)
            .first()
        )
        if existing:
            existing.clip_id = clip_id
            existing.source_youtube_id = source_youtube_id
            existing.normalized_title = normalize_title(title)
            existing.mp4_hash = mp4_hash
            existing.output_path = output_path
            existing.creator_name = creator_name
            existing.status = status
            existing.uploaded_youtube_id = uploaded_youtube_id
            db.commit()
            db.refresh(existing)
            return existing
        row = ScheduledSlot(
            clip_id=clip_id,
            source_youtube_id=source_youtube_id,
            normalized_title=normalize_title(title),
            mp4_hash=mp4_hash,
            output_path=output_path,
            slot_date_ist=slot_date_ist,
            slot_number=slot_number,
            creator_name=creator_name,
            status=status,
            uploaded_youtube_id=uploaded_youtube_id,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row

    @staticmethod
    def slots_for_date(db: Session, slot_date_ist: str) -> List[ScheduledSlot]:
        return (
            db.query(ScheduledSlot)
            .filter(ScheduledSlot.slot_date_ist == slot_date_ist)
            .order_by(ScheduledSlot.slot_number.asc())
            .all()
        )
