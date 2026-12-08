from sqlalchemy import inspect, text
from backend.app.core.database import engine


def _add_column(table: str, column: str, ddl: str):
    inspector = inspect(engine)
    if table not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns(table)}
    if column in existing:
        return
    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {ddl}"))


def ensure_schema():
    """SQLite-safe additive migrations for new pipeline columns."""
    try:
        _add_column("videos", "source_youtube_id", "source_youtube_id VARCHAR(32)")
        _add_column("clips", "source_youtube_id", "source_youtube_id VARCHAR(32)")
        _add_column("clips", "mp4_hash", "mp4_hash VARCHAR(64)")
        _add_column("clips", "public_url", "public_url VARCHAR(1024)")
        _add_column("trend_sources", "rights_confirmed", "rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE")
        # New Phase 3 columns
        _add_column("published_history", "title_a", "title_a VARCHAR(512)")
        _add_column("published_history", "title_b", "title_b VARCHAR(512)")
        _add_column("published_history", "current_title_variant", "current_title_variant VARCHAR(10) default 'a'")
        _add_column("published_history", "ctr_lift_log", "ctr_lift_log JSON")
        _add_column("tracked_channels", "id", "id VARCHAR(36) primary key")
        _add_column("tracked_channels", "channel_id", "channel_id VARCHAR(64) unique index")
        _add_column("tracked_channels", "handle", "handle VARCHAR(128)")
        _add_column("tracked_channels", "niche", "niche VARCHAR(100)")
        _add_column("tracked_channels", "min_view_threshold", "min_view_threshold INTEGER default 1000")
        _add_column("tracked_channels", "active", "active BOOLEAN default 1")
        _add_column("tracked_channels", "last_polled", "last_polled DATETIME")
        _add_column("channels", "niche", "niche VARCHAR(100)")
        _add_column("channels", "is_active", "is_active BOOLEAN default 1")
        _add_column("channels", "daily_slots_json", "daily_slots_json JSON")
    except Exception as exc:
        print(f"[Schema] migration notice: {exc}")
