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
    except Exception as exc:
        print(f"[Schema] migration notice: {exc}")
