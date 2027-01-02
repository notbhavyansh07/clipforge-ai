import { NextResponse } from 'next/server';
import { getGoogleAccessToken, getRecentChannelVideos, normalizeVideoTitle } from '@/lib/youtubeDedup';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const token = await getGoogleAccessToken(4000);
    if (!token) {
      return NextResponse.json({ success: false, videos: [], normalized_titles: [] });
    }
    const videos = await getRecentChannelVideos(token);
    const normalized_titles = videos.map((v) => normalizeVideoTitle(v.title));
    return NextResponse.json({
      success: true,
      count: videos.length,
      videos,
      normalized_titles,
    });
  } catch {
    return NextResponse.json({ success: false, videos: [], normalized_titles: [] });
  }
}
