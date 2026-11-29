from datetime import datetime
from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.config import settings
from backend.app.models.pipeline import TrendSource
from backend.app.models.clip import Clip
from backend.app.tasks.clip_pipeline_tasks import discover_trending_sources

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
