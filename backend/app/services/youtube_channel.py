from typing import List, Optional
import httpx


def list_recent_channel_videos(access_token: Optional[str]) -> List[dict]:
    if not access_token:
        return []
    headers = {"Authorization": f"Bearer {access_token}"}
    try:
        chan = httpx.get(
            "https://www.googleapis.com/youtube/v3/channels",
            params={"part": "contentDetails", "mine": "true"},
            headers=headers,
            timeout=8.0,
        )
        if chan.status_code != 200:
            return []
        uploads = (
            (chan.json().get("items") or [{}])[0]
            .get("contentDetails", {})
            .get("relatedPlaylists", {})
            .get("uploads")
        )
        if not uploads:
            return []
        listing = httpx.get(
            "https://www.googleapis.com/youtube/v3/playlistItems",
            params={"part": "snippet", "playlistId": uploads, "maxResults": 25},
            headers=headers,
            timeout=8.0,
        )
        if listing.status_code != 200:
            return []
        videos = []
        for item in listing.json().get("items") or []:
            snippet = item.get("snippet") or {}
            video_id = (snippet.get("resourceId") or {}).get("videoId")
            title = snippet.get("title") or ""
            if video_id and title:
                videos.append({
                    "videoId": video_id,
                    "title": title,
                    "publishedAt": snippet.get("publishedAt") or "",
                })
        return videos
    except Exception as exc:
        print(f"[YouTubeChannel] list failed: {exc}")
        return []


def list_recent_channel_titles(access_token: Optional[str]) -> List[str]:
    return [v["title"] for v in list_recent_channel_videos(access_token)]


def delete_channel_video(access_token: str, video_id: str) -> bool:
    try:
        res = httpx.delete(
            "https://www.googleapis.com/youtube/v3/videos",
            params={"id": video_id},
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10.0,
        )
        return res.status_code in (200, 204)
    except Exception as exc:
        print(f"[YouTubeChannel] delete failed: {exc}")
        return False
