from typing import Optional
import httpx
from backend.app.core.config import settings


def youtube_access_token(refresh_token_override: Optional[str] = None) -> Optional[str]:
    client_id = settings.GOOGLE_CLIENT_ID
    client_secret = settings.GOOGLE_CLIENT_SECRET
    refresh_token = refresh_token_override or settings.GOOGLE_REFRESH_TOKEN
    if not (client_id and client_secret and refresh_token):
        return None
    try:
        res = httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
            timeout=8.0,
        )
        data = res.json()
        if res.status_code == 200 and data.get("access_token"):
            return data["access_token"]
    except Exception as exc:
        print(f"[GoogleAuth] token refresh failed: {exc}")
    return None


def youtube_auth_headers() -> dict:
    token = youtube_access_token()
    return {"Authorization": f"Bearer {token}"} if token else {}


def youtube_api_key() -> Optional[str]:
    return settings.YOUTUBE_API_KEY or settings.GOOGLE_API_KEY or None
