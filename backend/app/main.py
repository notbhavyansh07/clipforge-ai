import os
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.app.core.config import settings
from backend.app.core.database import engine, Base
from backend.app.core.schema import ensure_schema
from backend.app.api import videos, clips, youtube, analytics, integrations, trends, system

# Register SQLAlchemy models before schema creation in the application lifespan.
import backend.app.models  # noqa: F401


def _start_background_services() -> threading.Event:
    Base.metadata.create_all(bind=engine)
    ensure_schema()
    try:
        from backend.app.core.db_seeder import seed_database_if_empty
        seed_database_if_empty()
    except Exception as exc:
        print(f"[Main] Seeder notice: {exc}")

    # Do not start the legacy SQLite autopilot daemon: it schedules hard-coded
    # seed clips and bypasses the persistent schedule/deduplication publisher.

    stop_event = threading.Event()
    try:
        from backend.app.services.trend_discovery import TrendDiscoveryService
        from backend.app.core.database import SessionLocal
        from backend.app.tasks.clip_pipeline_tasks import process_trending_queue

        def trend_loop() -> None:
            while not stop_event.is_set():
                db = SessionLocal()
                try:
                    TrendDiscoveryService.discover(db, min_queue=20)
                except Exception as loop_err:
                    print(f"[Main] Trend discovery loop: {loop_err}")
                finally:
                    db.close()
                try:
                    process_trending_queue(2)
                except Exception as worker_err:
                    print(f"[Main] Trend clip worker: {worker_err}")
                stop_event.wait(900)

        threading.Thread(target=trend_loop, daemon=True, name="clipforge-trend-worker").start()
        print("[Main] Viral discovery worker started.")
    except Exception as exc:
        print(f"[Main] Discovery worker startup notice: {exc}")
    return stop_event


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop_event = _start_background_services()
    try:
        yield
    finally:
        stop_event.set()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="ClipForge AI Engine - Turn long videos & live streams into viral short-form clips with one-click upload.",
    lifespan=lifespan,
)

# Credentialed CORS requests cannot safely use a wildcard origin. Set CORS_ORIGINS
# to a comma-separated list of deployed frontend origins in production.
cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(videos.router, prefix=settings.API_V1_STR)
app.include_router(clips.router, prefix=settings.API_V1_STR)
app.include_router(youtube.router, prefix=settings.API_V1_STR)
app.include_router(analytics.router, prefix=settings.API_V1_STR)
app.include_router(integrations.router, prefix=settings.API_V1_STR)
app.include_router(trends.router, prefix=settings.API_V1_STR)
app.include_router(system.router, prefix=settings.API_V1_STR)

# Serve generated clips statically if needed
if os.path.exists(settings.CLIPS_DIR):
    app.mount("/static/clips", StaticFiles(directory=settings.CLIPS_DIR), name="static_clips")


@app.get("/")
def root():
    return {
        "app": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "status": "online",
        "docs_url": "/docs",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}
