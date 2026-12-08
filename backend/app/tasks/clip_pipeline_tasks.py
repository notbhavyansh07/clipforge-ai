from backend.app.core.celery_app import celery_app
from backend.app.core.database import SessionLocal
from backend.app.models.pipeline import TrendSource
from backend.app.models.video import Video
from backend.app.services.trend_discovery import TrendDiscoveryService
from backend.app.services.clip_pipeline import ClipPipelineService
from backend.app.services.schedule_planner import SchedulePlannerService


@celery_app.task(name="tasks.discover_trending_sources")
def discover_trending_sources():
    db = SessionLocal()
    try:
        return TrendDiscoveryService.discover(db, min_queue=20)
    finally:
        db.close()


@celery_app.task(name="tasks.process_trending_queue")
def process_trending_queue(limit: int = 3):
    db = SessionLocal()
    results = []
    try:
        queued = TrendDiscoveryService.next_queued(db, limit=limit)
        for source in queued:
            if not source.rights_confirmed:
                source.status = "awaiting_permission"
                db.commit()
                continue
            source.status = "processing"
            db.commit()
            try:
                payload = ClipPipelineService.ingest_and_clip_url(
                    db,
                    source.url,
                    has_permission=bool(source.rights_confirmed),
                    creator_name=source.channel_title,
                    trend_source=source,
                    max_clips=4,
                )
                results.append({
                    "youtube_id": source.youtube_id,
                    "clips": len(payload.get("clips") or []),
                    "skipped": payload.get("skipped"),
                })
            except Exception as exc:
                source.status = "failed"
                source.error_message = str(exc)
                db.commit()
                results.append({"youtube_id": source.youtube_id, "error": str(exc)})
        SchedulePlannerService.ensure_lineup(db)
        return {"processed": results}
    finally:
        db.close()


@celery_app.task(name="tasks.render_ingested_video")
def render_ingested_video(video_id: str):
    db = SessionLocal()
    try:
        video = db.query(Video).filter(Video.id == video_id).first()
        if not video:
            return {"error": "Video not found"}
        if video.source_url and not video.file_path:
            return ClipPipelineService.ingest_and_clip_url(
                db,
                video.source_url,
                has_permission=bool(video.has_permission),
                creator_name=video.creator_name,
                creator_url=video.creator_url,
                video=video,
            )
        clips = ClipPipelineService.analyze_and_render(db, video)
        return {"video_id": video_id, "clips": len(clips)}
    finally:
        db.close()
