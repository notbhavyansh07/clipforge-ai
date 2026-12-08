import os
import re
import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.video import Video
from backend.app.models.clip import Clip
from backend.app.models.pipeline import TrendSource
from backend.app.services.ingest import IngestService
from backend.app.services.transcription import TranscriptionService
from backend.app.services.scene_detect import SceneDetectService
from backend.app.services.audio_analysis import AudioAnalysisService
from backend.app.services.segment_selector import SegmentSelectorService
from backend.app.services.virality_scorer import ViralityScorerService
from backend.app.services.ffmpeg_pipeline import FFmpegPipelineService
from backend.app.services.face_tracker import FaceTrackerService
from backend.app.services.caption_generator import CaptionGeneratorService
from backend.app.services.object_storage import ObjectStorageService
from backend.app.services.dedup_store import DedupStore, normalize_title

YOUTUBE_ID_RE = re.compile(
    r"(?:youtube\.com/watch\?v=|youtu\.be/|youtube\.com/shorts/|youtube\.com/live/)([a-zA-Z0-9_-]{11})"
)
CAPTION_PRESETS = ["karaoke_bold", "neon_cyber", "minimal"]


def extract_youtube_id(url: str) -> Optional[str]:
    if not url:
        return None
    match = YOUTUBE_ID_RE.search(url)
    return match.group(1) if match else None


class ClipPipelineService:
    @staticmethod
    def validate_video_media(duration: float, width: int, height: int, is_live: bool = False) -> None:
        if not is_live and not 180 <= float(duration or 0) <= 2700:
            raise ValueError(f"Source duration {float(duration or 0):.0f}s is outside the allowed 3–45 minute range.")
        if min(int(width or 0), int(height or 0)) < 1080:
            raise ValueError(f"Source resolution {int(width or 0)}x{int(height or 0)} is below the required 1080p minimum.")

    @classmethod
    def ingest_and_clip_url(
        cls,
        db: Session,
        url: str,
        has_permission: bool = False,
        creator_name: Optional[str] = None,
        creator_url: Optional[str] = None,
        max_clips: int = 5,
        video: Optional[Video] = None,
        trend_source: Optional[TrendSource] = None,
    ) -> Dict[str, Any]:
        IngestService.validate_permission(has_permission)
        source_id = extract_youtube_id(url)
        if source_id and DedupStore.is_duplicate(db, source_youtube_id=source_id):
            existing_clips = db.query(Clip).filter(Clip.source_youtube_id == source_id).all()
            return {
                "success": True,
                "skipped": True,
                "reason": "source already processed",
                "video": video,
                "clips": existing_clips,
            }

        if video is None:
            video = Video(
                title="Imported viral video",
                source_type="youtube",
                source_url=url,
                source_youtube_id=source_id,
                has_permission=has_permission,
                creator_name=creator_name,
                creator_url=creator_url,
                status="downloading",
            )
            db.add(video)
            db.commit()
            db.refresh(video)
        else:
            video.status = "downloading"
            video.source_youtube_id = video.source_youtube_id or source_id
            db.commit()

        download_dir = os.path.join(settings.UPLOAD_DIR, video.id)
        try:
            info = IngestService.download_stream_or_url(url, download_dir)
            if not info.get("has_audio"):
                raise ValueError("The downloaded source has no readable audio track; voice and sound cannot be included in the rendered clip.")
            duration = float(info.get("duration") or 0)
            width = int(info.get("width") or 0)
            height = int(info.get("height") or 0)
            cls.validate_video_media(duration, width, height, bool(info.get("is_live")))
        except Exception as exc:
            video.status = "failed"
            video.error_message = str(exc)
            db.commit()
            if trend_source:
                trend_source.status = "failed"
                trend_source.error_message = str(exc)
                db.commit()
            raise
        video.file_path = info["file_path"]
        video.title = info.get("title") or video.title
        video.duration = info.get("duration") or 0
        video.width = info.get("width") or 1920
        video.height = info.get("height") or 1080
        video.fps = info.get("fps") or 30
        video.creator_name = video.creator_name or info.get("creator_name")
        video.creator_url = video.creator_url or info.get("creator_url")
        video.is_live = bool(info.get("is_live"))
        db.commit()

        clips = cls.analyze_and_render(db, video, max_clips=max_clips)
        if trend_source:
            trend_source.status = "clipped" if clips else "failed"
            db.commit()
        return {"success": True, "skipped": False, "video": video, "clips": clips}

    @classmethod
    def analyze_and_render(cls, db: Session, video: Video, max_clips: int = 5) -> List[Clip]:
        if not video.file_path or not os.path.exists(video.file_path):
            video.status = "failed"
            video.error_message = "Source file missing after download"
            db.commit()
            return []
        try:
            cls.validate_video_media(video.duration, video.width, video.height, bool(video.is_live))
        except ValueError as exc:
            video.status = "failed"
            video.error_message = str(exc)
            db.commit()
            return []

        video.status = "transcribing"
        db.commit()
        transcript = TranscriptionService.transcribe(video.file_path)
        video.transcript = transcript

        video.status = "analyzing"
        db.commit()
        wav_path = os.path.join(settings.TEMP_DIR, f"{video.id}_audio.wav")
        AudioAnalysisService.extract_audio_wav(video.file_path, wav_path, settings.FFMPEG_PATH)
        audio_metrics = AudioAnalysisService.analyze_audio_peaks(wav_path)
        video.audio_metrics = audio_metrics
        scene_cuts = SceneDetectService.detect_scenes(video.file_path)
        video.scene_cuts = scene_cuts
        db.commit()
        if os.path.exists(wav_path):
            try:
                os.remove(wav_path)
            except Exception:
                pass

        segments = SegmentSelectorService.select_segments(
            duration=video.duration or 60.0,
            audio_peaks=(audio_metrics or {}).get("energy_peaks", []),
            scene_cuts=scene_cuts or [],
            transcript_segments=transcript or [],
            max_segments=max_clips,
        )
        rendered: List[Clip] = []
        for idx, segment in enumerate(segments):
            clip = cls._render_segment(db, video, segment, idx)
            if clip:
                rendered.append(clip)
        video.status = "ready" if rendered else "failed"
        if not rendered:
            video.error_message = "No Shorts-length segments could be rendered"
        db.commit()
        return rendered

    @classmethod
    def _render_segment(cls, db: Session, video: Video, segment: Dict[str, Any], idx: int) -> Optional[Clip]:
        start = float(segment["start_time"])
        end = min(float(segment["end_time"]), start + 59.0)
        duration = round(end - start, 2)
        if duration < 12 or duration >= 60:
            return None

        words = []
        for seg in video.transcript or []:
            for word in seg.get("words", []):
                if start <= float(word.get("start", 0)) <= end:
                    words.append(word)

        text = segment.get("description") or video.title or "Viral Short"
        virality = ViralityScorerService.evaluate_clip_heuristic(
            candidate_text=text,
            start_time=start,
            end_time=end,
            audio_peaks=(video.audio_metrics or {}).get("energy_peaks", []),
            wpm=165.0,
        )
        title = (segment.get("title") or f"{video.title} Peak {idx + 1}")[:90]
        if DedupStore.is_duplicate(
            db,
            source_youtube_id=video.source_youtube_id,
            title=title,
        ):
            title = f"{title} · Cut {idx + 1}"

        clip = Clip(
            id=str(uuid.uuid4()),
            video_id=video.id,
            title=title[:120],
            hook_text=segment.get("hook_text") or video.title,
            description=segment.get("description") or video.title,
            start_time=start,
            end_time=end,
            duration=duration,
            virality_score=virality["virality_score"],
            score_breakdown=virality["breakdown"],
            virality_reason=virality["virality_reason"],
            status="rendering",
            captions_data=words or None,
            caption_style={"preset": CAPTION_PRESETS[idx % len(CAPTION_PRESETS)]},
            tags=["#Shorts", "#Viral", "#Trending", f"#{(video.creator_name or 'Gaming').replace(' ', '')}"],
            location=video.creator_name,
            incident_type="High-energy viral peak",
            source_youtube_id=video.source_youtube_id,
        )
        db.add(clip)
        db.commit()
        db.refresh(clip)

        crop_x = None
        crop_w = int((video.height or 1080) * (9.0 / 16.0))
        crop_h = video.height or 1080
        try:
            crops = FaceTrackerService.calculate_smooth_crops(video.file_path, start, end)
            if crops:
                crop_x = crops[0]["crop_x"]
                crop_w = crops[0]["crop_w"]
                crop_h = crops[0]["crop_h"]
        except Exception:
            pass

        ass_path = None
        if words:
            ass_path = os.path.join(settings.TEMP_DIR, f"{clip.id}.ass")
            CaptionGeneratorService.generate_ass(
                words_data=words,
                output_ass_path=ass_path,
                style_preset=CAPTION_PRESETS[idx % len(CAPTION_PRESETS)],
                clip_start_time=start,
                incident_tag=(clip.hook_text or clip.title)[:36],
            )

        temp_out = os.path.join(settings.TEMP_DIR, f"{clip.id}.mp4")
        success = FFmpegPipelineService.render_clip(
            input_video_path=video.file_path,
            output_clip_path=temp_out,
            start_time=start,
            end_time=end,
            crop_x=crop_x,
            crop_w=crop_w,
            crop_h=crop_h,
            ass_subtitle_path=ass_path,
            enable_audio_norm=True,
            color_preset="viral_vibrant",
            enable_punch_in_zoom=True,
            enable_retention_bar=True,
            split_screen=False,
            hook_headline=clip.hook_text,
        )
        if not success:
            clip.status = "failed"
            db.commit()
            return None

        stored = ObjectStorageService.persist_clip(temp_out, clip.id)
        thumb_path = os.path.join(settings.TEMP_DIR, f"{clip.id}_thumb.jpg")
        FFmpegPipelineService.extract_thumbnail(stored["local_path"], thumb_path, timestamp=min(1.2, duration / 3))
        thumb = ObjectStorageService.persist_thumbnail(thumb_path, clip.id)
        clip.output_path = stored["local_path"]
        clip.public_url = stored["public_url"]
        clip.mp4_hash = stored["mp4_hash"]
        clip.thumbnail_path = thumb["public_url"]
        clip.status = "rendered"
        db.commit()
        db.refresh(clip)

        for leftover in (ass_path, temp_out, thumb_path):
            if leftover and os.path.exists(leftover) and leftover != clip.output_path:
                try:
                    os.remove(leftover)
                except Exception:
                    pass
        return clip
