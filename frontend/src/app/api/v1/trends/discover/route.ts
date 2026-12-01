import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

const REGIONS = ['IN', 'US', 'GB'];
const CATEGORIES = ['20', '24', '28'];
const RADAR = ['GTA 6', 'IShowSpeed', 'CarryMinati', 'viral gaming challenge', 'MrBeast'];

async function getAccessToken(): Promise<string | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    return res.ok && data.access_token ? data.access_token : null;
  } catch {
    return null;
  }
}

function parseIsoDuration(value: string): number {
  const m = value?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function scoreItem(item: any) {
  const views = Number(item.statistics?.viewCount || 0);
  const likes = Number(item.statistics?.likeCount || 0);
  const comments = Number(item.statistics?.commentCount || 0);
  const published = item.snippet?.publishedAt ? Date.parse(item.snippet.publishedAt) : Date.now();
  const hours = Math.max((Date.now() - published) / 3600000, 0.25);
  const views_per_hour = views / hours;
  const engagement_ratio = (likes + comments) / Math.max(views, 1);
  const comment_burst = comments / hours;
  const breakout_multiplier = Number(Math.min(25, views_per_hour / 2500).toFixed(2));
  const freshness_score = Number(Math.max(0, 100 - hours * 1.4).toFixed(1));
  const opportunity_tier =
    breakout_multiplier >= 5 ? 'MEGA OUTLIER (5x+)' : breakout_multiplier >= 2.5 ? 'BREAKOUT (2.5x+)' : 'TRENDING';
  const virality_score = views_per_hour * 0.45 + engagement_ratio * 8_000_000 * 0.35 + comment_burst * 0.2;
  const duration = parseIsoDuration(item.contentDetails?.duration || '');
  return {
    youtube_id: item.id,
    url: `https://www.youtube.com/watch?v=${item.id}`,
    title: item.snippet?.title || 'Trending Video',
    channel: item.snippet?.channelTitle || 'Creator',
    thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || '',
    views,
    likes,
    comments,
    published_at: item.snippet?.publishedAt,
    views_per_hour,
    engagement_ratio,
    comment_burst,
    breakout_multiplier,
    freshness_score,
    opportunity_tier,
    virality_score,
    duration_seconds: duration,
    is_short: duration > 0 && duration <= 60,
  };
}

async function fetchChart(token: string, region: string, category: string) {
  const ytRes = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&chart=mostPopular&regionCode=${region}&videoCategoryId=${category}&maxResults=8`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
  );
  if (!ytRes.ok) return [];
  const data = await ytRes.json();
  return (data.items || []).map(scoreItem);
}

async function fetchRadar(token: string, query: string) {
  const publishedAfter = new Date(Date.now() - 48 * 3600000).toISOString();
  const searchRes = await fetch(
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=viewCount&videoDuration=medium&maxResults=5&q=${encodeURIComponent(query)}&publishedAfter=${encodeURIComponent(publishedAfter)}`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
  );
  if (!searchRes.ok) return [];
  const search = await searchRes.json();
  const ids = (search.items || []).map((i: any) => i.id?.videoId).filter(Boolean);
  if (!ids.length) return [];
  const details = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
  );
  if (!details.ok) return [];
  const data = await details.json();
  return (data.items || []).map(scoreItem);
}

export async function GET(request: Request) {
  try {
    try {
      const backend = await fetch(`${backendBaseUrl()}/api/v1/trends/discover`, {
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      });
      if (backend.ok) {
        const payload = await backend.json();
        if (Array.isArray(payload?.videos) && payload.videos.length >= 8) {
          return NextResponse.json(payload);
        }
      }
    } catch {}

    const url = new URL(request.url);
    const region = url.searchParams.get('region') || 'IN';
    const token = await getAccessToken();
    const collected: any[] = [];

    if (token) {
      const jobs: Promise<any[]>[] = [];
      for (const r of REGIONS) {
        for (const c of CATEGORIES) jobs.push(fetchChart(token, r, c).catch(() => []));
      }
      for (const q of RADAR) jobs.push(fetchRadar(token, q).catch(() => []));
      const batches = await Promise.all(jobs);
      batches.forEach((b) => collected.push(...b));
    }

    const unique = new Map<string, any>();
    for (const video of collected) {
      if (!video?.youtube_id || video.is_short) continue;
      unique.set(video.youtube_id, video);
    }
    const videos = Array.from(unique.values()).sort((a, b) => b.virality_score - a.virality_score).slice(0, 24);

    if (videos.length > 0) {
      return NextResponse.json({
        success: true,
        source: 'youtube_trending_api',
        region,
        count: videos.length,
        videos,
      });
    }

    return NextResponse.json({
      success: true,
      source: 'curated_viral_radar',
      region,
      count: 0,
      videos: [],
      message: 'Connect YouTube API credentials to fill the live 15–20 video trending queue.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Viral discovery failed' },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const backend = await fetch(`${backendBaseUrl()}/api/v1/trends/discover`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
    });
    if (backend.ok) return NextResponse.json(await backend.json());
  } catch {}
  return NextResponse.json({ success: true, worker: 'frontend_only' });
}
