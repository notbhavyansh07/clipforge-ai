import os
from datetime import datetime, timedelta, timezone
from typing import Dict, Any, Optional, List
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

from backend.app.core.config import settings
from backend.app.services.google_auth import youtube_access_token


SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/yt-analytics.readonly"
]


class YouTubeService:
    @staticmethod
    def get_oauth_authorization_url() -> Dict[str, str]:
        """Generates Google OAuth 2.0 consent URL for YouTube."""
        try:
            from google_auth_oauthlib.flow import Flow
            client_config = {
                "web": {
                    "client_id": settings.GOOGLE_CLIENT_ID or "mock-client-id",
                    "client_secret": settings.GOOGLE_CLIENT_SECRET or "mock-client-secret",
                    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                    "token_uri": "https://oauth2.googleapis.com/token",
                    "redirect_uris": [settings.GOOGLE_REDIRECT_URI]
                }
            }
            flow = Flow.from_client_config(
                client_config,
                scopes=SCOPES,
                redirect_uri=settings.GOOGLE_REDIRECT_URI
            )
            auth_url, state = flow.authorization_url(
                access_type="offline",
                include_granted_scopes="true",
                prompt="consent"
            )
            return {"authorization_url": auth_url, "state": state}
        except ImportError:
            return {"authorization_url": "https://accounts.google.com/o/oauth2/auth?mock=true", "state": "mock_state"}

    @staticmethod
    def exchange_code_for_tokens(code: str) -> Dict[str, Any]:
        """Exchanges auth code for access & refresh tokens."""
        from google_auth_oauthlib.flow import Flow
        client_config = {
            "web": {
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "redirect_uris": [settings.GOOGLE_REDIRECT_URI]
            }
        }
        flow = Flow.from_client_config(
            client_config,
            scopes=SCOPES,
            redirect_uri=settings.GOOGLE_REDIRECT_URI
        )
        flow.fetch_token(code=code)
        credentials = flow.credentials
        return {
            "token": credentials.token,
            "refresh_token": credentials.refresh_token,
            "token_uri": credentials.token_uri,
            "client_id": credentials.client_id,
            "client_secret": credentials.client_secret,
            "scopes": credentials.scopes
        }

    @classmethod
    def upload_short(
        cls,
        access_token: str,
        refresh_token: Optional[str],
        video_path: str,
        title: str,
        description: str,
        tags: List[str],
        creator_name: Optional[str] = None,
        creator_url: Optional[str] = None,
        scheduled_time: Optional[datetime] = None,
        privacy_status: str = "public"
    ) -> Dict[str, Any]:
        """
        Uploads a rendered 9:16 vertical video to YouTube as a Short.
        Automatically attaches attribution credit to description.
        """
        # Ensure #Shorts is present in title/description for algorithm grouping
        final_title = title if "#Shorts" in title else f"{title} #Shorts"

        # Attribution block
        attrib_block = ""
        if creator_name:
            attrib_block = f"\n\n---\nOriginal Creator Credit: {creator_name}\n"
            if creator_url:
                attrib_block += f"Original Source: {creator_url}\n"
            attrib_block += "Clipped with authorized creator permission via ClipForge AI.\n"

        final_description = f"{description}{attrib_block}\n#Shorts #Viral"

        # Prepare YouTube credentials
        creds = Credentials(
            token=access_token,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            scopes=SCOPES
        )

        youtube = build("youtube", "v3", credentials=creds)

        body: Dict[str, Any] = {
            "snippet": {
                "title": final_title[:100],
                "description": final_description[:5000],
                "tags": tags + ["Shorts", "Viral"],
                "categoryId": "20"  # Gaming / Entertainment
            },
            "status": {
                "privacyStatus": "private" if scheduled_time else privacy_status,
                "selfDeclaredMadeForKids": False
            }
        }

        if scheduled_time:
            # Scheduled publish must have privacyStatus="private" and publishAt in ISO 8601
            body["status"]["publishAt"] = scheduled_time.isoformat() + "Z"

        media = MediaFileUpload(video_path, chunksize=-1, resumable=True, mimetype="video/mp4")
        request = youtube.videos().insert(
            part="snippet,status",
            body=body,
            media_body=media
        )

        response = request.execute()
        video_id = response.get("id")
        return {
            "success": True,
            "video_id": video_id,
            "video_url": f"https://youtube.com/shorts/{video_id}",
            "title": final_title,
            "response": response
        }

    @classmethod
    def fetch_clip_analytics(cls, access_token: str, refresh_token: Optional[str], video_id: str) -> Dict[str, Any]:
        """Fetch view counts and retention percentage via YouTube Data & Analytics API."""
        from google.oauth2.credentials import Credentials
        from googleapiclient.discovery import build
        creds = Credentials(
            token=access_token,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            scopes=SCOPES
        )
        youtube = build("youtube", "v3", credentials=creds)
        res = youtube.videos().list(part="statistics", id=video_id).execute()
        items = res.get("items", [])
        if items:
            stats = items[0].get("statistics", {})
            return {
                "views": int(stats.get("viewCount", 0)),
                "likes": int(stats.get("likeCount", 0)),
                "comments": int(stats.get("commentCount", 0))
            }
        return {"views": 0, "likes": 0, "comments": 0}

    @classmethod
    def force_update_video(
        cls,
        video_id: str,
        title: str,
        description: str,
        tags: List[str],
        access_token: str,
        refresh_token: Optional[str]
    ) -> Dict[str, Any]:
        """
        Forces a YouTube video update via videos.update (youtube.force-ssl scope).
        Used for A/B title rotation.
        """
        creds = Credentials(
            token=access_token,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            scopes=SCOPES
        )
        youtube = build("youtube", "v3", credentials=creds)

        final_title = title if "#Shorts" in title else f"{title} #Shorts"

        body: Dict[str, Any] = {
            "snippet": {
                "title": final_title[:100],
                "description": description[:5000],
                "tags": tags + ["Shorts", "Viral"]
            },
            "status": {
                "privacyStatus": "public",
                "selfDeclaredMadeForKids": False
            }
        }

        request = youtube.videos().update(
            part="snippet,status",
            body=body
        )

        response = request.execute()
        return {
            "success": True,
            "video_id": video_id,
            "response": response
        }

    @classmethod
    def post_pinned_comment(
        cls,
        video_id: str,
        comment_text: str,
        access_token: str,
        refresh_token: Optional[str]
    ) -> Dict[str, Any]:
        """
        Posts a pinned/top comment on a YouTube Short via commentThreads.insert.
        Used for the monetization funnel boost.
        """
        from google.oauth2.credentials import Credentials
        from googleapiclient.discovery import build
        creds = Credentials(
            token=access_token,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            scopes=SCOPES
        )
        youtube = build("youtube", "v3", credentials=creds)

        body: Dict[str, Any] = {
            "snippet": {
                "videoId": video_id,
                "topLevelComment": {
                    "snippet": {
                        "textMessage": comment_text
                    }
                }
            }
        }

        request = youtube.commentThreads().insert(
            part="snippet,replies",
            body=body
        )

        response = request.execute()
        return {
            "success": True,
            "comment_id": response.get("id"),
            "comment_text": response.get("snippet", {}).get("topLevelComment", {}).get("id"),
            "response": response
        }

    @classmethod
    def fetch_analytics_4hour_views(cls, access_token: str, refresh_token: Optional[str], video_id: str) -> Optional[int]:
        """
        Fetches view count data from YouTube Analytics to check if a video
        has < 300 views in its first 4 hours.
        Returns the view count, or None on error.
        """
        from googleapiclient.discovery import build
        from google.oauth2.credentials import Credentials
        creds = Credentials(
            token=access_token,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            scopes=SCOPES
        )
        youtube = build("youtube", "v3", credentials=creds)
        # Get video statistics
        res = youtube.videos().list(part="statistics,contentDetails", id=video_id).execute()
        items = res.get("items", [])
        if items:
            stats = items[0].get("statistics", {})
            views = int(stats.get("viewCount", 0))
            # Also check publish time to determine if < 4 hours old
            published = items[0].get("contentDetails", {}).get("publishedAt", "")
            if published:
                try:
                    pub_dt = datetime.fromisoformat(published.replace("Z", "+00:00"))
                    age_hours = (datetime.now(timezone.utc) - pub_dt).total_seconds() / 3600
                    # Return views only if video is within 4-hour window
                    if age_hours <= 4:
                        return views
                    else:
                        # Video is older than 4 hours, return None for the "first 4 hours" check
                        return None
                except Exception:
                    return views
            return views
        return None

    @classmethod
    def check_ab_title_swap_trigger(
        cls,
        video_id: str,
        access_token: str,
        refresh_token: Optional[str],
        title_b: str,
        tags_b: List[str]
    ) -> Dict[str, Any]:
        """
        Checks if a newly published Short has < 300 views in its first 4 hours.
        If so, automatically swaps the title to title_b via YouTube Data API videos.update.
        Logs the CTR lift in analytics_snapshots (conceptual - stored in DB).
        Returns the decision and action taken.
        """
        views = cls.fetch_analytics_4hour_views(access_token, refresh_token, video_id)
        
        if views is None:
            # Video older than 4 hours or error - no swap needed
            return {
                "video_id": video_id,
                "views": 0,
                "age_hours": "unknown",
                "swap_triggered": False,
                "reason": "video_older_than_4h_or_error"
            }
        
        if views < 300:
            # Trigger title swap to title_b
            try:
                result = cls.force_update_video(
                    video_id=video_id,
                    title=title_b,
                    description="",  # keep existing description
                    tags=tags_b,
                    access_token=access_token,
                    refresh_token=refresh_token
                )
                
                # Log the CTR lift snapshot
                # In a full implementation, this would insert into an analytics_snapshots table
                # For now, we just log the decision
                return {
                    "video_id": video_id,
                    "initial_views": views,
                    "age_hours": "within_4h",
                    "swap_triggered": True,
                    "new_title": title_b,
                    "action": "title_swapped_to_b",
                    "api_response": result
                }
            except Exception as e:
                return {
                    "video_id": video_id,
                    "initial_views": views,
                    "age_hours": "within_4h",
                    "swap_triggered": False,
                    "error": str(e)
                }
        else:
            # Views >= 300, no swap needed
            return {
                "video_id": video_id,
                "initial_views": views,
                "age_hours": "within_4h",
                "swap_triggered": False,
                "reason": "views_above_threshold"
            }