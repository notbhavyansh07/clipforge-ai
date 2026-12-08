import os
import uuid
from typing import List
from urllib.parse import urlsplit
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.config import settings
from backend.app.models.video import Video
from backend.app.schemas.video import VideoCreateURL, VideoBase, VideoDetail
from backend.app.services.ingest import IngestService
from backend.app.tasks.ingest_tasks import process_video_ingest
from backend.app.tasks.live_tasks import monitor_live_stream_task

router = APIRouter(prefix="/videos", tags=["Videos"])

@router.post("/ingest/url", response_model=VideoBase)
def ingest_url(payload: VideoCreateURL, db: Session = Depends(get_db)):
    # 1. Require strict confirmation of permission/ownership
    try:
        IngestService.validate_permission(payload.has_permission)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail=str(exc))

    try:
        parsed_url = urlsplit(payload.url)
        port = parsed_url.port
    except ValueError:
        raise HTTPException(status_code=400, detail="The supplied source URL is invalid.")
    allowed_hosts = {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be", "twitch.tv", "www.twitch.tv", "m.twitch.tv", "clips.twitch.tv"}
    if parsed_url.scheme != "https" or parsed_url.hostname not in allowed_hosts or port not in (None, 443) or parsed_url.username or parsed_url.password:
        raise HTTPException(status_code=400, detail="Only HTTPS YouTube and Twitch URLs are supported.")

    # 2. Determine source type
    lower_url = payload.url.lower()
    from backend.app.services.clip_pipeline import extract_youtube_id

    source_type = "twitch" if "twitch.tv" in lower_url else "youtube"

    video = Video(
        title=f"Imported from {source_type.title()}",
        source_type=source_type,
        source_url=payload.url,
        source_youtube_id=extract_youtube_id(payload.url),
        has_permission=payload.has_permission,
        creator_name=payload.creator_name,
        creator_url=payload.creator_url,
        is_live=payload.is_live,
        status="pending"
    )
    db.add(video)
    db.commit()
    db.refresh(video)

    # 3. Dispatch Celery task
    if payload.is_live:
        monitor_live_stream_task.delay(video.id, payload.url)
    else:
        process_video_ingest.delay(video.id)

    return video

@router.post("/ingest/upload", response_model=VideoBase)
def ingest_upload(
    file: UploadFile = File(...),
    has_permission: bool = Form(...),
    creator_name: str = Form(None),
    creator_url: str = Form(None),
    db: Session = Depends(get_db)
):
    try:
        IngestService.validate_permission(has_permission)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail=str(exc))

    original_name = os.path.basename(file.filename or "")
    allowed_extensions = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
    if not original_name or os.path.splitext(original_name)[1].lower() not in allowed_extensions:
        raise HTTPException(status_code=415, detail="Upload a supported video file (MP4, MOV, MKV, WebM, AVI, or M4V).")

    # Save with a unique, sanitized server-side name; never trust the client's path.
    target_dir = os.path.join(settings.UPLOAD_DIR, "raw")
    os.makedirs(target_dir, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex}_{original_name}"
    dest_path = IngestService.save_upload(file.file, safe_name, target_dir)
    if not os.path.getsize(dest_path):
        os.remove(dest_path)
        raise HTTPException(status_code=400, detail="Uploaded video file is empty.")

    media_info = IngestService.get_media_info(dest_path)
    if not media_info.get("has_audio"):
        os.remove(dest_path)
        raise HTTPException(status_code=422, detail="This video has no readable audio track. Upload a clip with its original voice/sound so ClipForge can preserve it.")

    video = Video(
        title=os.path.splitext(original_name)[0],
        source_type="upload",
        file_path=dest_path,
        duration=media_info["duration"],
        width=media_info["width"],
        height=media_info["height"],
        fps=media_info["fps"],
        has_permission=has_permission,
        creator_name=creator_name,
        creator_url=creator_url,
        status="pending"
    )
    db.add(video)
    db.commit()
    db.refresh(video)

    process_video_ingest.delay(video.id)
    return video

@router.get("", response_model=List[VideoBase])
def list_videos(db: Session = Depends(get_db)):
    return db.query(Video).order_by(Video.created_at.desc()).all()

@router.get("/{video_id}", response_model=VideoDetail)
def get_video(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    return video

@router.post("/{video_id}/retry", response_model=VideoBase)
def retry_video_processing(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    video.status = "pending"
    video.error_message = None
    db.commit()
    db.refresh(video)

    process_video_ingest.delay(video.id)
    return video

@router.delete("/{video_id}")
def delete_video(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    if video.file_path and os.path.exists(video.file_path):
        try:
            os.remove(video.file_path)
        except Exception:
            pass

    db.delete(video)
    db.commit()
    return {"message": "Video deleted successfully"}
