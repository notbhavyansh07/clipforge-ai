import { NextResponse } from 'next/server';
import { getRecentChannelVideos, normalizeVideoTitle } from '@/lib/youtubeDedup';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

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

async function fetchVideoStats(token: string, ids: string[]): Promise<Map<string, { views: number; likes: number; comments: number }>> {
  const statsMap = new Map<string, { views: number; likes: number; comments: number }>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    try {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${chunk.join(',')}`,
        { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) continue;
      const data = await res.json();
      for (const item of data?.items || []) {
        statsMap.set(item.id, {
          views: Number(item?.statistics?.viewCount || 0),
          likes: Number(item?.statistics?.likeCount || 0),
          comments: Number(item?.statistics?.commentCount || 0),
        });
      }
    } catch {}
  }
  return statsMap;
}

async function analyzeChannelDuplicates(token: string) {
  const videos = await getRecentChannelVideos(token);
  const statsMap = await fetchVideoStats(token, videos.map((v) => v.videoId));

  const enriched = videos.map((v) => {
    const st = statsMap.get(v.videoId) || { views: 0, likes: 0, comments: 0 };
    return { ...v, ...st };
  });

  const groups = new Map<string, typeof enriched>();
  for (const video of enriched) {
    const key = normalizeVideoTitle(video.title);
    const list = groups.get(key) || [];
    list.push(video);
    groups.set(key, list);
  }

  const duplicate_groups = Array.from(groups.values())
    .filter((g) => g.length > 1)
    .map((g) => {
      // Keep the copy with highest views/reach; mark only lower/zero-view duplicates for removal
      const sorted = [...g].sort((a, b) => (b.views - a.views) || (b.likes - a.likes) || (Date.parse(b.publishedAt) - Date.parse(a.publishedAt)));
      const keep = sorted[0];
      const removable = sorted.slice(1).filter((v) => v.views === 0 || v.views < keep.views || v.views < 25);
      return {
        normalized_title: normalizeVideoTitle(keep.title),
        keep,
        remove: removable,
        all: sorted,
      };
    })
    .filter((g) => g.remove.length > 0);

  return {
    total_videos: enriched.length,
    videos: enriched,
    duplicate_groups,
    duplicate_ids: duplicate_groups.flatMap((g) => g.remove.map((v) => v.videoId)),
  };
}

export async function GET() {
  const token = await getAccessToken();
  if (token) {
    const audit = await analyzeChannelDuplicates(token);
    return NextResponse.json({
      success: true,
      count: audit.total_videos,
      duplicate_groups: audit.duplicate_groups,
      duplicate_ids: audit.duplicate_ids,
      videos: audit.videos,
    });
  }

  try {
    const backend = await fetch(`${backendBaseUrl()}/api/v1/youtube/cleanup-duplicates`, {
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (backend.ok) return NextResponse.json(await backend.json());
  } catch {}

  return NextResponse.json({ success: false, duplicate_groups: [], duplicate_ids: [], count: 0 });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (!body?.confirm) {
    return NextResponse.json(
      { success: false, error: 'Set confirm=true to delete selected low-view duplicate Shorts.' },
      { status: 400 }
    );
  }

  const token = await getAccessToken();
  if (token) {
    const audit = await analyzeChannelDuplicates(token);
    const targetIds: string[] = Array.isArray(body.video_ids) && body.video_ids.length > 0
      ? body.video_ids
      : audit.duplicate_ids;

    const deleted_ids: string[] = [];
    const failed_ids: Array<{ id: string; error: string }> = [];

    for (const id of targetIds) {
      try {
        const delRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        });
        if (delRes.ok || delRes.status === 204) {
          deleted_ids.push(id);
        } else {
          const errText = await delRes.text().catch(() => String(delRes.status));
          failed_ids.push({ id, error: errText });
        }
      } catch (e: any) {
        failed_ids.push({ id, error: e?.message || 'Delete request failed' });
      }
    }

    return NextResponse.json({
      success: failed_ids.length === 0 || deleted_ids.length > 0,
      deleted_count: deleted_ids.length,
      deleted_ids,
      failed_ids,
      kept_high_reach: audit.duplicate_groups.map((g) => ({
        videoId: g.keep.videoId,
        title: g.keep.title,
        views: g.keep.views,
      })),
    });
  }

  try {
    const backend = await fetch(`${backendBaseUrl()}/api/v1/youtube/cleanup-duplicates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    return NextResponse.json(await backend.json(), { status: backend.status });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Cleanup failed' }, { status: 500 });
  }
}
