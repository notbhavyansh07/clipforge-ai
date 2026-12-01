import os
import json
import urllib.request
from typing import Optional, Dict, Any


VOICEBOX_URL = os.getenv("VOICEBOX_URL", "http://127.0.0.1:17493").rstrip("/")


def check_voicebox_health() -> Dict[str, Any]:
    """Check whether a local/remote Voicebox (jamiepine/voicebox) server is reachable."""
    try:
        req = urllib.request.Request(f"{VOICEBOX_URL}/health", method="GET")
        with urllib.request.urlopen(req, timeout=3) as resp:
            if resp.status == 200:
                return {"available": True, "url": VOICEBOX_URL}
    except Exception as exc:
        return {"available": False, "url": VOICEBOX_URL, "error": str(exc)}
    return {"available": False, "url": VOICEBOX_URL}


def generate_voicebox_speech(
    text: str,
    profile_id: Optional[str] = None,
    language: str = "en",
) -> Optional[bytes]:
    """
    Generate cloned AI voiceover WAV/audio bytes via Voicebox (POST /generate).
    Returns None if Voicebox server is offline or no profile is configured.
    """
    target_profile = profile_id or os.getenv("VOICEBOX_PROFILE_ID", "")
    if not text.strip():
        return None

    try:
        if not target_profile:
            req = urllib.request.Request(f"{VOICEBOX_URL}/profiles", method="GET")
            with urllib.request.urlopen(req, timeout=3) as resp:
                profiles = json.loads(resp.read().decode("utf-8"))
                if isinstance(profiles, list) and profiles:
                    target_profile = profiles[0].get("id", "")
        if not target_profile:
            return None

        payload = json.dumps({
            "profile_id": target_profile,
            "text": text,
            "language": language,
        }).encode("utf-8")

        gen_req = urllib.request.Request(
            f"{VOICEBOX_URL}/generate",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(gen_req, timeout=20) as resp:
            if resp.status == 200:
                return resp.read()
    except Exception:
        return None
    return None
