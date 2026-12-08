from typing import Any, Dict, List, Optional


MAX_SHORT_SECONDS = 59.0
MIN_SEGMENT = 15.0
IDEAL_MIN = 18.0
IDEAL_MAX = 45.0
MIN_SPACING = 20.0


class SegmentSelectorService:
    @classmethod
    def select_segments(
        cls,
        duration: float,
        audio_peaks: Optional[List[float]] = None,
        scene_cuts: Optional[List[float]] = None,
        transcript_segments: Optional[List[Dict[str, Any]]] = None,
        max_segments: int = 5,
    ) -> List[Dict[str, Any]]:
        """Pick 3-5 distinct non-overlapping 15-45s windows, always < 60s."""
        total = max(float(duration or 0), MIN_SEGMENT)
        peaks = sorted(set(float(p) for p in (audio_peaks or []) if 0 <= float(p) < total))
        cuts = sorted(set(float(c) for c in (scene_cuts or []) if 0 < float(c) < total))
        windows: List[Dict[str, Any]] = []

        seeds = peaks[:] if peaks else [total * ratio for ratio in (0.12, 0.28, 0.44, 0.60, 0.76)]
        for seed in seeds:
            start = max(0.0, seed - 4.0)
            end = min(total, start + 28.0)
            if end - start < MIN_SEGMENT:
                start = max(0.0, end - 22.0)
            start = cls._snap(start, cuts, toward="start")
            end = cls._snap(end, cuts, toward="end")
            end = min(start + IDEAL_MAX, end, start + MAX_SHORT_SECONDS - 0.05, total)
            if end - start < MIN_SEGMENT:
                end = min(total, start + IDEAL_MIN)
            if end - start < MIN_SEGMENT:
                continue
            if end - start >= MAX_SHORT_SECONDS:
                end = start + MAX_SHORT_SECONDS - 0.15
            windows.append({"start_time": round(start, 2), "end_time": round(end, 2), "seed": seed})

        windows.sort(key=lambda w: w["start_time"])
        selected: List[Dict[str, Any]] = []
        for window in windows:
            if any(cls._overlaps(window, existing) for existing in selected):
                continue
            selected.append(window)
            if len(selected) >= max_segments:
                break

        if len(selected) < 3 and total >= MIN_SEGMENT * 3:
            step = max(MIN_SEGMENT + 2.0, min(IDEAL_MAX, total / 5.0))
            cursor = 0.0
            selected = []
            while cursor + MIN_SEGMENT <= total and len(selected) < max_segments:
                end = min(total, cursor + min(IDEAL_MAX, 32.0), cursor + MAX_SHORT_SECONDS - 0.15)
                selected.append({"start_time": round(cursor, 2), "end_time": round(end, 2), "seed": cursor})
                cursor = end + MIN_SPACING

        scored = []
        for idx, window in enumerate(selected[:max_segments]):
            start, end = window["start_time"], window["end_time"]
            duration_w = round(end - start, 2)
            peak_hits = [p for p in peaks if start <= p <= end]
            text = cls._text_in_window(transcript_segments or [], start, end)
            scored.append({
                "start_time": start,
                "end_time": end,
                "duration": duration_w,
                "peak_count": len(peak_hits),
                "title": (text[:48].strip() or f"Viral Peak #{idx + 1}").title(),
                "hook_text": (text.split(".")[0][:72] if text else "WAIT FOR THIS!").strip(),
                "description": text[:280] or f"High-energy {duration_w:.0f}s vertical Short.",
            })
        scored.sort(key=lambda item: item["peak_count"], reverse=True)
        return scored[:max_segments]

    @staticmethod
    def _snap(timestamp: float, cuts: List[float], toward: str) -> float:
        if not cuts:
            return timestamp
        nearest = min(cuts, key=lambda cut: abs(cut - timestamp))
        if abs(nearest - timestamp) <= 1.4:
            return nearest
        return timestamp

    @staticmethod
    def _overlaps(a: Dict[str, Any], b: Dict[str, Any], pad: float = MIN_SPACING) -> bool:
        return not (a["end_time"] + pad <= b["start_time"] or b["end_time"] + pad <= a["start_time"])

    @staticmethod
    def _text_in_window(segments: List[Dict[str, Any]], start: float, end: float) -> str:
        parts = []
        for seg in segments:
            seg_start = float(seg.get("start", 0))
            seg_end = float(seg.get("end", 0))
            if seg_end < start or seg_start > end:
                continue
            parts.append(seg.get("text", ""))
        return " ".join(parts).strip()
