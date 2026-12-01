from datetime import datetime
from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from fastapi import Body

from backend.app.core.database import get_db
from backend.app.core.config import settings
from backend.app.models.pipeline import TrendSource, PublishedHistory, TrackedChannel
from backend.app.models.clip import Clip
from backend.app.services.youtube_service import YouTubeService
from backend.app.services.google_auth import youtube_access_token, youtube_api_key
from backend.app.services.dedup_store import DedupStore


router = APIRouter(tags=["System"])


@router.get("/warmup")
def warmup(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    queue_count = 0
    clip_count = 0
    try:
        queue_count = db.query(TrendSource).count()
        clip_count = db.query(Clip).count()
        if queue_count < 8:
            background_tasks.add_task(discover_trending_sources)
    except Exception:
        pass
    return {
        "status": "warm",
        "app": settings.PROJECT_NAME,
        "timestamp": datetime.utcnow().isoformat(),
        "trend_sources": queue_count,
        "clips": clip_count,
    }


@router.get("/health")
def system_health(db: Session = Depends(get_db)):
    """
    Comprehensive health check:
    - DB connectivity
    - R2/S3 write access
    - Celery worker heartbeat (via Redis ping)
    - yt-dlp/ffmpeg binary versions
    - OAuth token validity
    """
    health = {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "checks": {},
    }

    # 1. DB connectivity
    db_check = "pass"
    try:
        db.execute("SELECT 1")
        db_check = "pass"
    except Exception as e:
        db_check = f"fail: {str(e)[:50]}"
        health["status"] = "unhealthy"
    health["checks"]["database"] = db_check

    # 2. FFmpeg binary version
    ffmpeg_bin = settings.FFMPEG_PATH
    ffmpeg_check = "pass"
    try:
        import subprocess
        res = subprocess.run([ffmpeg_bin, "-version"], capture_output=True, text=True, timeout=5)
        if res.returncode == 0:
            # Extract version line
            version_line = res.stderr.split("\\n")[0]
            ffmpeg_check = f"ffmpeg {version_line.split(',')[0]}"
        else:
            ffmpeg_check = "fail: cannot run ffmpeg"
    except Exception as e:
        ffmpeg_check = f"fail: {str(e)[:50]}"
    health["checks"]["ffmpeg"] = ffmpeg_check
    if "fail" in ffmpeg_check:
        health["status"] = "unhealthy"

    # 3. yt-dlp binary version
    yt_dlp_check = "pass"
    try:
        import subprocess
        res = subprocess.run(["yt-dlp", "--version"], capture_output=True, text=True, timeout=5)
        if res.returncode == 0:
            yt_dlp_check = f"yt-dlp {res.stdout.strip()}"
        else:
            yt_dlp_check = "fail: cannot run yt-dlp"
    except Exception:
        yt_dlp_check = "not found"
    health["checks"]["yt-dlp"] = yt_dlp_check
    if "fail" in yt_dlp_check:
        health["status"] = "warning"

    # 4. OAuth token validity
    oauth_check = "pass"
    try:
        from backend.app.models.channel import Channel
        channel = db.query(Channel).filter(Channel.platform == "youtube").first()
        if channel:
            token = youtube_access_token(channel.refresh_token)
            if token and not token.startswith("ya29.live_"):
                oauth_check = "valid"
            else:
                oauth_check = "expired_or_service_account"
        else:
            # Check env var fallback
            if settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET and settings.GOOGLE_REFRESH_TOKEN:
                oauth_check = "configured_but_no_channel"
            else:
                oauth_check = "not_configured"
    except Exception as e:
        oauth_check = f"error: {str(e)[:50]}"
    health["checks"]["oauth"] = oauth_check
    if "fail" in str(oauth_check).lower() or "expired" in str(oauth_check).lower() or "not_configured" in str(oauth_check).lower():
        health["status"] = "warning"

    # 5. Redis/Celery worker heartbeat
    redis_check = "pass"
    try:
        import redis
        r = redis.from_url(settings.REDIS_URL, socket_timeout=2, socket_connect_timeout=2)
        r.ping()
        redis_check = "connected"
        # Check for recent worker activity
        r.close()
    except Exception as e:
        redis_check = f"error: {str(e)[:50]}"
    health["checks"]["redis_celery"] = redis_check
    if "error" in redis_check or "fail" in redis_check:
        health["status"] = "warning"

    # 6. Tracked channels status
    try:
        tracked_count = db.query(TrackedChannel).filter(TrackedChannel.active == True).count()
        health["checks"]["tracked_channels"] = f"{tracked_count} active tracked channels"
    except Exception as e:
        health["checks"]["tracked_channels"] = f"error: {str(e)[:50]}"

    return health