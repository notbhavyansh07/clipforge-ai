import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import httpx
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.pipeline import TrendSource, TrackedChannel
from backend.app.services.dedup_store import DedupStore
from backend.app.services.google_auth import youtube_access_token, youtube_api_key

REGIONS = ["IN", "US", "GB"]
CATEGORIES = ["20", "24", "28"]  # Gaming, Entertainment, Science/Tech
RADAR_QUERIES = [
    "GTA 6",
    "GTA VI livestream",
    "IShowSpeed",
    "CarryMinati live",
    "viral gaming challenge",
    "MrBeast",
    "world record gaming",
    "insane stream highlight",
]
YT_API = "https://www.googleapis.com/youtube/v3"
RSS_BASE = "https://www.youtube.com/feeds/videos.xml?channel_id="

RSS_POLL_INTERVAL_MINUTES = 15  # Every 15 minutes, 0 YouTube API quota cost


def parse_iso_duration(value: str) -> float:
    if not value:
        return 0.0
    match = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", value)
    if not match:
        return 0.0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return float(hours * 3600 + minutes * 60 + seconds)


def _hours_since(published_at: Optional[datetime]) -> float:
    if not published_at:
        return 24.0
    if published_at.tzinfo is None:
        published_at = published_at.replace(tzinfo=timezone.utc)
    delta = datetime.now(timezone.utc) - published_at
    return max(delta.total_seconds() / 3600.0, 0.25)


def score_video(views: int, likes: int, comments: int, published_at: Optional[datetime]) -> Dict[str, float]:
    hours = _hours_since(published_at)
    views_per_hour = views / hours
    engagement = (likes + comments) / max(views, 1)
    comment_burst = comments / hours
    virality = (views_per_hour * 0.45) + (engagement * 8_000_000 * 0.35) + (comment_burst * 0.20)
    return {
        "views_per_hour": round(views_per_hour, 2),
        "engagement_ratio": round(engagement, 6),
        "comment_burst": round(comment_burst, 2),
        "virality_score": round(virality, 2),
    }


class TrendDiscoveryService:
    @staticmethod
    def _auth_params() -> Dict[str, str]:
        key = youtube_api_key()
        return {"key": key} if key else {}

    @staticmethod
    def _headers() -> Dict[str, str]:
        token = youtube_access_token()
        return {"Authorization": f"Bearer {token}"} if token else {}

    @classmethod
    def _get(cls, path: str, params: Dict[str, Any]) -> Dict[str, Any]:
        query = {**cls._auth_params(), **params}
        headers = cls._headers()
        if not query.get("key") and not headers:
            return {}
        res = httpx.get(f"{YT_API}/{path}", params=query, headers=headers, timeout=8.0)
        if res.status_code != 200:
            print(f"[TrendDiscovery] {path} failed: {res.status_code} {res.text[:200]}")
            return {}
        return res.json()

    @classmethod
    def fetch_most_popular(cls, region: str, category_id: str, max_results: int = 8) -> List[Dict[str, Any]]:
        data = cls._get(
            "videos",
            {
                "part": "snippet,statistics,contentDetails",
                "chart": "mostPopular",
                "regionCode": region,
                "videoCategoryId": category_id,
                "maxResults": max_results,
            },
        )
        return cls._map_video_items(data.get("items") or [], region, category_id)

    @classmethod
    def fetch_keyword_radar(cls, query: str, max_results: int = 6) -> List[Dict[str, Any]]:
        published_after = (datetime.now(timezone.utc) - timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M:%SZ")
        search = cls._get(
            "search",
            {
                "part": "snippet",
                "q": query,
                "type": "video",
                "order": "viewCount",
                "publishedAfter": published_after,
                "videoDuration": "medium",
                "maxResults": max_results,
            },
        )
        ids = [item.get("id", {}).get("videoId") for item in (search.get("items") or [])]
        ids = [vid for vid in ids if vid]
        if not ids:
            return []
        details = cls._get(
            "videos",
            {
                "part": "snippet,statistics,contentDetails",
                "id": ",".join(ids),
            },
        )
        return cls._map_video_items(details.get("items") or [], "RADAR", query)

    @classmethod
    def _map_video_items(cls, items: List[Dict[str, Any]], region: str, category_id: str) -> List[Dict[str, Any]]:
        mapped = []
        for item in items:
            snippet = item.get("snippet") or {}
            stats = item.get("statistics") or {}
            details = item.get("contentDetails") or {}
            duration = parse_iso_duration(details.get("duration", ""))
            published_raw = snippet.get("publishedAt")
            published_at = None
            if published_raw:
                try:
                    published_at = datetime.fromisoformat(published_raw.replace("Z", "+00:00"))
                except Exception:
                    published_at = None
            views = int(stats.get("viewCount") or 0)
            likes = int(stats.get("likeCount") or 0)
            comments = int(stats.get("commentCount") or 0)
            scores = score_video(views, likes, comments, published_at)
            youtube_id = item.get("id") if isinstance(item.get("id"), str) else (item.get("id") or {}).get("videoId")
            if not youtube_id:
                continue
            mapped.append({
                "youtube_id": youtube_id,
                "url": f"https://www.youtube.com/watch?v={youtube_id}",
                "title": snippet.get("title") or "Trending Video",
                "channel_title": snippet.get("channelTitle") or "Creator",
                "thumbnail": (snippet.get("thumbnails") or {}).get("high", {}).get("url")
                or (snippet.get("thumbnails") or {}).get("default", {}).get("url")
                or "",
                "region": region,
                "category_id": str(category_id),
                "views": views,
                "likes": likes,
                "comments": comments,
                "duration_seconds": duration,
                "published_at": published_at,
                "is_short": 0 < duration <= 60,
                **scores,
            })
        return mapped

    @classmethod
    def discover(cls, db: Session, min_queue: int = 20) -> Dict[str, Any]:
        collected: List[Dict[str, Any]] = []
        try:
            for region in REGIONS:
                for category in CATEGORIES:
                    collected.extend(cls.fetch_most_popular(region, category, max_results=6))
            for query in RADAR_QUERIES:
                collected.extend(cls.fetch_keyword_radar(query, max_results=5))
        except Exception as exc:
            print(f"[TrendDiscovery] live fetch notice: {exc}")

        # --- NEW: Poll tracked channels via RSS ---
        try:
            tracked = db.query(TrackedChannel).filter(TrackedChannel.active == True).all()
            now = datetime.now(timezone.utc)
            for ch in tracked:
                last_polled = ch.last_polled
                if last_polled and last_polled.tzinfo is None:
                    last_polled = last_polled.replace(tzinfo=timezone.utc)
                last_polled = last_polled or (now - timedelta(minutes=RSS_POLL_INTERVAL_MINUTES) + timedelta(minutes=1))
                if (now - last_polled).total_seconds() < (RSS_POLL_INTERVAL_MINUTES * 60):
                    continue  # respect the 15-min polling interval per channel
                try:
                    rss_url = RSS_BASE + ch.channel_id
                    res = httpx.get(rss_url, timeout=10.0)
                    if res.status_code == 200:
                        import xml.etree.ElementTree as ET
                        root = ET.fromstring(res.text)
                        atom_ns = {"atom": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
                        entries = root.findall("atom:entry", atom_ns) if root is not None else []
                        for item in entries:
                            title = (item.findtext("atom:title", default="", namespaces=atom_ns) or "").strip()
                            video_id = item.findtext("yt:videoId", default="", namespaces=atom_ns)
                            published_raw = item.findtext("atom:published", default="", namespaces=atom_ns)
                            link = f"https://www.youtube.com/watch?v={video_id}" if video_id else ""
                            if not video_id:
                                continue
                            # Skip if already in trend_sources (dedup)
                            existing = db.query(TrendSource).filter(TrendSource.youtube_id == video_id).first()
                            if existing:
                                continue
                            # Check min_view_threshold if available
                            threshold = ch.min_view_threshold or 0
                            stats = cls._get("videos", {"part": "statistics", "id": video_id})
                            stats_items = stats.get("items") or []
                            views = int((stats_items[0].get("statistics") or {}).get("viewCount") or 0) if stats_items else 0
                            if views < threshold:
                                continue
                            published_at_dt = None
                            if published_raw:
                                try:
                                    published_at_dt = datetime.fromisoformat(published_raw.replace("Z", "+00:00"))
                                    if published_at_dt.tzinfo is not None:
                                        published_at_dt = published_at_dt.astimezone(timezone.utc).replace(tzinfo=None)
                                except Exception:
                                    published_at_dt = None
                            # Queue the video for clipping
                            db.add(
                                TrendSource(
                                    youtube_id=video_id,
                                    url=link,
                                    title=title or f"New video from {ch.handle}",
                                    channel_title=ch.handle.replace("@", "") or ch.niche or "Creator",
                                    thumbnail="",  # RSS doesn't provide thumbnail easily
                                    region="US",
                                    category_id="20",  # default gaming
                                    views=views,
                                    likes=0,
                                    comments=0,
                                    duration_seconds=0,
                                    published_at=published_at_dt,
                                    views_per_hour=0,
                                    engagement_ratio=0.0,
                                    comment_burst=0.0,
                                    virality_score=0.0,
                                    status="awaiting_permission",
                                    is_short=False,
                                    rights_confirmed=False,
                                )
                            )
                            print(f"[TrendDiscovery] Added candidate from tracked channel {ch.handle}: {title[:60]}")
                        ch.last_polled = now.replace(tzinfo=None)
                    db.commit()
                except Exception as e:
                    print(f"[TrendDiscovery] RSS poll error for {ch.handle}: {e}")
                    ch.last_polled = now  # still advance the poll clock
                    db.commit()
        except Exception as e:
            print(f"[TrendDiscovery] tracked channel poll notice: {e}")

        unique: Dict[str, Dict[str, Any]] = {}
        for video in collected:
            unique[video["youtube_id"]] = video
        ranked = sorted(unique.values(), key=lambda v: v.get("virality_score", 0), reverse=True)

        inserted = 0
        skipped_shorts = 0
        skipped_dupes = 0
        skipped_duration = 0
        for video in ranked:
            if video.get("is_short"):
                skipped_shorts += 1
                continue
            if not 180 <= float(video.get("duration_seconds") or 0) <= 2700:
                skipped_duration += 1
                continue
            if DedupStore.is_duplicate(db, source_youtube_id=video["youtube_id"], title=video["title"]):
                skipped_dupes += 1
                continue
            existing = db.query(TrendSource).filter(TrendSource.youtube_id == video["youtube_id"]).first()
            if existing:
                existing.views = video["views"]
                existing.likes = video["likes"]
                existing.comments = video["comments"]
                existing.virality_score = video["virality_score"]
                existing.views_per_hour = video["views_per_hour"]
                existing.engagement_ratio = video["engagement_ratio"]
                existing.comment_burst = video["comment_burst"]
                continue
            db.add(
                TrendSource(
                    youtube_id=video["youtube_id"],
                    url=video["url"],
                    title=video["title"],
                    channel_title=video["channel_title"],
                    thumbnail=video["thumbnail"],
                    region=video["region"],
                    category_id=video["category_id"],
                    views=video["views"],
                    likes=video["likes"],
                    comments=video["comments"],
                    duration_seconds=video["duration_seconds"],
                    published_at=video["published_at"].replace(tzinfo=None) if video["published_at"] else None,
                    views_per_hour=video["views_per_hour"],
                    engagement_ratio=video["engagement_ratio"],
                    comment_burst=video["comment_burst"],
                    virality_score=video["virality_score"],
                    status="awaiting_permission",
                    is_short=False,
                    rights_confirmed=False,
                )
            )
            inserted += 1

        db.commit()
        queue_count = db.query(TrendSource).filter(TrendSource.status.in_(["queued", "clipped"])).count()
        if queue_count < min_queue:
            print(f"[TrendDiscovery] queue size {queue_count} below {min_queue}; live API may be unconfigured.")

        sources = (
            db.query(TrendSource)
            .order_by(TrendSource.virality_score.desc())
            .limit(24)
            .all()
        )
        return {
            "success": True,
            "source": "youtube_data_api + RSS" if ranked else "empty",
            "inserted": inserted,
            "skipped_shorts": skipped_shorts,
            "skipped_duration": skipped_duration,
            "skipped_dupes": skipped_dupes,
            "queue_count": queue_count,
            "count": len(sources),
            "videos": [cls.serialize(row) for row in sources],
        }

    @staticmethod
    def serialize(row: TrendSource) -> Dict[str, Any]:
        return {
            "id": row.id,
            "youtube_id": row.youtube_id,
            "url": row.url,
            "title": row.title,
            "channel": row.channel_title,
            "channel_title": row.channel_title,
            "thumbnail": row.thumbnail,
            "region": row.region,
            "views": row.views,
            "likes": row.likes,
            "comments": row.comments,
            "published_at": row.published_at.isoformat() if row.published_at else None,
            "views_per_hour": row.views_per_hour,
            "engagement_ratio": row.engagement_ratio,
            "comment_burst": row.comment_burst,
            "virality_score": row.virality_score,
            "status": row.status,
            "duration_seconds": row.duration_seconds,
            "rights_confirmed": bool(row.rights_confirmed),
        }

    @staticmethod
    def next_queued(db: Session, limit: int = 4) -> List[TrendSource]:
        return (
            db.query(TrendSource)
            .filter(
                TrendSource.status == "queued",
                TrendSource.is_short.is_(False),
                TrendSource.rights_confirmed.is_(True),
            )
            .order_by(TrendSource.virality_score.desc())
            .limit(limit)
            .all()
        )
