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

export async function GET() {
  try {
    const backend = await fetch(`${backendBaseUrl()}/api/v1/youtube/cleanup-duplicates`, {
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (backend.ok) return NextResponse.json(await backend.json());
  } catch {}

  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json({ success: false, duplicate_groups: [], duplicate_ids: [], count: 0 });
  }
  const videos = await getRecentChannelVideos(token);
  const groups = new Map<string, typeof videos>();
  for (const video of videos) {
    const key = normalizeVideoTitle(video.title);
    const list = groups.get(key) || [];
    list.push(video);
    groups.set(key, list);
  }
  const duplicate_groups = Array.from(groups.values()).filter((g) => g.length > 1);
  return NextResponse.json({
    success: true,
    count: videos.length,
    duplicate_groups,
    duplicate_ids: duplicate_groups.flatMap((g) => g.slice(1).map((v) => v.videoId)),
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (!body?.confirm) {
    return NextResponse.json(
      { success: false, error: 'Set confirm=true to delete selected duplicate Shorts.' },
      { status: 400 }
    );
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
