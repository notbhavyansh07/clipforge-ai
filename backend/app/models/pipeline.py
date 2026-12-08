import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, Integer, DateTime, Text, Boolean, JSON, UniqueConstraint, Index
from backend.app.core.database import Base


class TrendSource(Base):
    __tablename__ = "trend_sources"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    youtube_id = Column(String(32), nullable=False, unique=True, index=True)
    url = Column(String(1024), nullable=False)
    title = Column(String(512), nullable=False)
    channel_title = Column(String(255), nullable=True)
    thumbnail = Column(String(1024), nullable=True)
    region = Column(String(8), nullable=True)
    category_id = Column(String(16), nullable=True)
    views = Column(Integer, default=0)
    likes = Column(Integer, default=0)
    comments = Column(Integer, default=0)
    duration_seconds = Column(Float, default=0.0)
    published_at = Column(DateTime, nullable=True)
    views_per_hour = Column(Float, default=0.0)
    engagement_ratio = Column(Float, default=0.0)
    comment_burst = Column(Float, default=0.0)
    virality_score = Column(Float, default=0.0)
    status = Column(String(40), default="queued")  # queued, processing, clipped, skipped, failed
    is_short = Column(Boolean, default=False)
    rights_confirmed = Column(Boolean, default=False, nullable=False)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TrackedChannel(Base):
    __tablename__ = "tracked_channels"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    channel_id = Column(String(64), nullable=False, unique=True, index=True)  # YouTube channel ID
    handle = Column(String(128), nullable=False)  # e.g., "@CarryisLive"
    niche = Column(String(100), nullable=True)  # e.g., "gaming", "tech", "entertainment"
    min_view_threshold = Column(Integer, default=1000)  # minimum views for clip consideration
    active = Column(Boolean, default=True)  # whether monitoring is active
    last_polled = Column(DateTime, nullable=True, onupdate=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)


class PublishedHistory(Base):
    __tablename__ = "published_history"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    clip_id = Column(String(64), nullable=False, index=True)
    source_youtube_id = Column(String(32), nullable=True, index=True)
    normalized_title = Column(String(512), nullable=False, index=True)
    mp4_hash = Column(String(64), nullable=True, index=True)
    output_path = Column(String(1024), nullable=True)
    slot_date_ist = Column(String(16), nullable=True, index=True)
    slot_number = Column(Integer, nullable=True)
    uploaded_youtube_id = Column(String(32), nullable=True, index=True)
    title_a = Column(String(512), nullable=True)  # A/B test variant A
    title_b = Column(String(512), nullable=True)  # A/B test variant B
    current_title_variant = Column(String(50), default="a")  # "a" or "b"
    ctr_lift_log = Column(JSON, nullable=True)  # [{ "variant": "b", "views": 150, "ctr": 4.2, "timestamp": "..." }]
    created_at = Column(DateTime, default=datetime.utcnow)


class ScheduledSlot(Base):
    __tablename__ = "scheduled_slots"
    __table_args__ = (
        UniqueConstraint("slot_date_ist", "slot_number", name="uq_slot_date_number"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    clip_id = Column(String(64), nullable=False, index=True)
    source_youtube_id = Column(String(32), nullable=True, index=True)
    normalized_title = Column(String(512), nullable=False, index=True)
    mp4_hash = Column(String(64), nullable=True)
    output_path = Column(String(1024), nullable=True)
    slot_date_ist = Column(String(16), nullable=False, index=True)
    slot_number = Column(Integer, nullable=False)
    uploaded_youtube_id = Column(String(32), nullable=True)
    creator_name = Column(String(255), nullable=True)
    status = Column(String(40), default="scheduled")  # scheduled, published, skipped
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
