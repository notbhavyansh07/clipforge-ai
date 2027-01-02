import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

const REGIONS = ['IN', 'US', 'GB'];
const CATEGORIES = ['20', '24', '28'];
const RADAR = ['GTA 6', 'IShowSpeed', 'CarryMinati', 'viral gaming challenge', 'MrBeast'];
const PUBLIC_TRENDING_CHANNELS: Array<{ id: string; name: string }> = [
  { id: 'UCX6OQ3DkcsbYNE6H8uQQuVA', name: 'MrBeast' },
  { id: 'UCWsDFcIhY2DBi3GB5uykGZw', name: 'IShowSpeed' },
  { id: 'UCj22tfcQrWG7EMEKS0qLeEg', name: 'CarryMinati' },
  { id: 'UCX8pnu3DYUnx8qy8V_c6oHg', name: 'Techno Gamerz' },
  { id: 'UCY1kMZp36IQSyNx_9h4mpCg', name: 'Mark Rober' },
  { id: 'UCDogdKl7t7NHzQ95aEwkdMw', name: 'Sidemen' },
];

async function fetchPublicYouTubeRss(): Promise<any[]> {
  const results = await Promise.all(
    PUBLIC_TRENDING_CHANNELS.map(async (ch) => {
      try {
        const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return [];
        const xml = await res.text();
        const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
        return entries.slice(0, 4).map((entry) => {
          const vidMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
          const titleMatch = entry.match(/<title>([^<]+)<\/title>/);
          const pubMatch = entry.match(/<published>([^<]+)<\/published>/);
          const viewsMatch = entry.match(/views="(\d+)"/);
          const thumbMatch = entry.match(/<media:thumbnail url="([^"]+)"/);
          const youtube_id = vidMatch?.[1]?.trim() || '';
          const title = (titleMatch?.[1] || 'Trending Video')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'");
          const published_at = pubMatch?.[1] || new Date().toISOString();
          const views = Number(viewsMatch?.[1] || 250000);
          const hours = Math.max((Date.now() - Date.parse(published_at)) / 3600000, 0.5);
          const views_per_hour = views / hours;
          const breakout_multiplier = Number(Math.min(25, Math.max(1.5, views_per_hour / 2500)).toFixed(2));
          const freshness_score = Number(Math.max(5, 100 - hours * 0.4).toFixed(1));
          return {
            youtube_id,
            url: `https://www.youtube.com/watch?v=${youtube_id}`,
            title,
            channel: ch.name,
            thumbnail: thumbMatch?.[1] || `https://i.ytimg.com/vi/${youtube_id}/hqdefault.jpg`,
            views,
            likes: Math.round(views * 0.045),
            comments: Math.round(views * 0.004),
            published_at,
            views_per_hour,
            engagement_ratio: 0.049,
            comment_burst: Math.round((views * 0.004) / hours),
            breakout_multiplier,
            freshness_score,
            opportunity_tier: breakout_multiplier >= 5 ? 'MEGA OUTLIER (5x+)' : breakout_multiplier >= 2.5 ? 'BREAKOUT (2.5x+)' : 'TRENDING',
            virality_score: views_per_hour * 0.45 + 0.049 * 8_000_000 * 0.35,
            duration_seconds: 600,
            is_short: title.toLowerCase().includes('#shorts'),
          };
        }).filter((v) => Boolean(v.youtube_id));
      } catch {
        return [];
      }
    })
  );
  return results.flat();
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function fetchGoogleTrendsRss(region: string): Promise<Array<{ topic: string; traffic: string; source: string }>> {
  try {
    const res = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(region)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    return items.slice(0, 10).map((item) => {
      const titleMatch = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
      const trafficMatch = item.match(/<ht:approx_traffic>([^<]+)<\/ht:approx_traffic>/);
      return {
        topic: decodeXmlEntities((titleMatch?.[1] || '').trim()),
        traffic: (trafficMatch?.[1] || 'Trending').trim(),
        source: 'google_trends_rss',
      };
    }).filter((t) => Boolean(t.topic));
  } catch {
    return [];
  }
}

async function fetchHackerNewsTopics(): Promise<Array<{ topic: string; traffic: string; source: string }>> {
  try {
    const res = await fetch('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=6', {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.hits || [])
      .filter((h: any) => Boolean(h?.title))
      .map((h: any) => ({
        topic: String(h.title).trim(),
        traffic: `${Number(h.points || 100)}+ pts`,
        source: 'hacker_news',
      }));
  } catch {
    return [];
  }
}

function extractYouTubeIdFromUrl(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/);
  return m?.[1] || null;
}

async function fetchRedditViralVideos(): Promise<any[]> {
  try {
    const res = await fetch(
      'https://www.reddit.com/r/LivestreamFail+Damnthatsinteresting+nextfuckinglevel+videos/hot.json?limit=25',
      {
        headers: { 'User-Agent': 'ClipForge-AgentReach/1.0' },
        cache: 'no-store',
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const children = json?.data?.children || [];
    const out: any[] = [];
    for (const entry of children) {
      const d = entry?.data;
      if (!d) continue;
      const targetUrl = String(d.url_overridden_by_dest || d.url || '');
      const ytId = extractYouTubeIdFromUrl(targetUrl);
      if (!ytId) continue;
      const ups = Number(d.ups || 500);
      const comments = Number(d.num_comments || 40);
      const createdMs = Number(d.created_utc || Date.now() / 1000) * 1000;
      const hours = Math.max((Date.now() - createdMs) / 3600000, 0.5);
      const views = Math.max(ups * 45, 50000);
      const views_per_hour = views / hours;
      const breakout_multiplier = Number(Math.min(25, Math.max(1.8, ups / 300)).toFixed(2));
      out.push({
        youtube_id: ytId,
        url: `https://www.youtube.com/watch?v=${ytId}`,
        title: String(d.title || 'Reddit Viral Clip'),
        channel: `r/${d.subreddit || 'viral'} (${d.author || 'creator'})`,
        thumbnail: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        views,
        likes: ups,
        comments,
        published_at: new Date(createdMs).toISOString(),
        views_per_hour,
        engagement_ratio: Number(Math.min(0.15, (ups + comments) / Math.max(views, 1)).toFixed(4)),
        comment_burst: Math.round(comments / hours),
        breakout_multiplier,
        freshness_score: Number(Math.max(10, 100 - hours * 0.5).toFixed(1)),
        opportunity_tier: breakout_multiplier >= 5 ? 'MEGA OUTLIER (5x+)' : breakout_multiplier >= 2.5 ? 'BREAKOUT (2.5x+)' : 'TRENDING',
        virality_score: views_per_hour * 0.45 + ups * 12,
        duration_seconds: 300,
        is_short: String(d.title || '').toLowerCase().includes('#shorts'),
        source_platform: 'reddit_viral',
      });
    }
    return out;
  } catch {
    return [];
  }
}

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
    let youtubeApiActive = false;

    if (token) {
      const jobs: Promise<any[]>[] = [];
      for (const r of REGIONS) {
        for (const c of CATEGORIES) jobs.push(fetchChart(token, r, c).catch(() => []));
      }
      for (const q of RADAR) jobs.push(fetchRadar(token, q).catch(() => []));
      const batches = await Promise.all(jobs);
      batches.forEach((b) => collected.push(...b));
      youtubeApiActive = collected.length > 0;
    }

    const [rssVideos, redditVideos, trendingTopics, hnTopics] = await Promise.all([
      collected.length < 12 ? fetchPublicYouTubeRss() : Promise.resolve([]),
      fetchRedditViralVideos(),
      fetchGoogleTrendsRss(region),
      fetchHackerNewsTopics(),
    ]);

    collected.push(...rssVideos, ...redditVideos);

    const unique = new Map<string, any>();
    for (const video of collected) {
      if (!video?.youtube_id || video.is_short) continue;
      if (!unique.has(video.youtube_id)) {
        unique.set(video.youtube_id, video);
      }
    }
    const videos = Array.from(unique.values()).sort((a, b) => b.virality_score - a.virality_score).slice(0, 24);

    const sources_active = {
      youtube_api: youtubeApiActive,
      youtube_rss: rssVideos.length > 0,
      reddit_viral: redditVideos.length > 0,
      google_trends_rss: trendingTopics.length > 0,
      hacker_news: hnTopics.length > 0,
    };
    const mergedTopics = [...trendingTopics, ...hnTopics].slice(0, 14);

    if (videos.length > 0) {
      return NextResponse.json({
        success: true,
        source: youtubeApiActive ? 'agent_reach_hybrid' : 'agent_reach_zero_fee',
        region,
        count: videos.length,
        sources_active,
        trending_topics: mergedTopics,
        videos,
      });
    }

    return NextResponse.json({
      success: true,
      source: 'curated_viral_radar',
      region,
      count: 0,
      sources_active,
      trending_topics: mergedTopics,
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
