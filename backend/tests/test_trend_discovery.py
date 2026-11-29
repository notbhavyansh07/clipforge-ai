from datetime import datetime, timedelta, timezone
from backend.app.services.trend_discovery import parse_iso_duration, score_video
from backend.app.services.clip_pipeline import extract_youtube_id
from backend.app.services.dedup_store import normalize_title
from backend.app.services.segment_selector import SegmentSelectorService


def test_parse_iso_duration_short_and_long():
    assert parse_iso_duration("PT45S") == 45
    assert parse_iso_duration("PT1M12S") == 72
    assert parse_iso_duration("PT1H2M3S") == 3723


def test_score_video_prefers_velocity():
    recent = datetime.now(timezone.utc) - timedelta(hours=2)
    older = datetime.now(timezone.utc) - timedelta(hours=40)
    hot = score_video(200_000, 12_000, 4_000, recent)
    cold = score_video(200_000, 12_000, 4_000, older)
    assert hot["views_per_hour"] > cold["views_per_hour"]
    assert hot["virality_score"] > cold["virality_score"]


def test_extract_youtube_id_variants():
    assert extract_youtube_id("https://www.youtube.com/watch?v=abcdefghijk") == "abcdefghijk"
    assert extract_youtube_id("https://youtu.be/abcdefghijk") == "abcdefghijk"
    assert extract_youtube_id("https://www.youtube.com/shorts/abcdefghijk") == "abcdefghijk"


def test_normalize_title_strips_shorts_hashtags():
    assert normalize_title("Insane Crash!! #Shorts") == "insane crash"


def test_segment_selector_never_exceeds_59s():
    peaks = [8, 40, 90, 140, 200]
    cuts = [10, 38, 70, 110, 160]
    segs = SegmentSelectorService.select_segments(
        duration=240,
        audio_peaks=peaks,
        scene_cuts=cuts,
        transcript_segments=[{"start": 0, "end": 20, "text": "wait for this crash"}],
        max_segments=5,
    )
    assert 3 <= len(segs) <= 5
    for seg in segs:
        assert 15 <= seg["duration"] < 60
        assert seg["end_time"] - seg["start_time"] < 60


def test_segment_selector_non_overlapping():
    segs = SegmentSelectorService.select_segments(duration=180, audio_peaks=[12, 50, 95], max_segments=4)
    for i, a in enumerate(segs):
        for b in segs[i + 1 :]:
            assert a["end_time"] <= b["start_time"] or b["end_time"] <= a["start_time"]
