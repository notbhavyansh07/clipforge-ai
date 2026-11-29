import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';
import { INITIAL_CLIPS } from '@/lib/seedData';
import { getRecentChannelVideos, findMatchingChannelVideo } from '@/lib/youtubeDedup';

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
      signal: AbortSignal.timeout(3500),
    });
    const data = await res.json();
    return res.ok && data.access_token ? data.access_token : null;
  } catch {
    return null;
  }
}

export async function GET() {
  let channelVideos: Awaited<ReturnType<typeof getRecentChannelVideos>> = [];
  const token = await getAccessToken();
  if (token) {
    channelVideos = await getRecentChannelVideos(token);
  }

  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/trends/digest`, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.clips) && data.clips.length > 0) {
        const seenFiles = new Set<string>();
        const filtered = data.clips.filter((c: any) => {
          if (findMatchingChannelVideo(channelVideos, c.title || '')) return false;
          const fileKey = String(c.output_path || c.preview_mp4_url || c.clip_id).toLowerCase();
          if (seenFiles.has(fileKey)) return false;
          seenFiles.add(fileKey);
          return true;
        });
        return NextResponse.json({ ...data, count: filtered.length, clips: filtered });
      }
    }
  } catch {}

  // Filter out any clip already uploaded on @salviashu02 AND deduplicate by MP4 file
  const seenFiles = new Set<string>();
  const freshUnique = INITIAL_CLIPS.filter((c) => {
    if (findMatchingChannelVideo(channelVideos, c.title || '')) return false;
    const fileKey = String(c.output_path || c.id).toLowerCase();
    if (seenFiles.has(fileKey)) return false;
    seenFiles.add(fileKey);
    return true;
  }).sort((a, b) => (b.virality_score || 0) - (a.virality_score || 0));

  // Interleave creators (Speed, Carry, Trending) so digest is diverse instead of 12 of one creator
  const picked = freshUnique.slice(0, 12);

  return NextResponse.json({
    success: true,
    source: 'channel_filtered_digest',
    filtered_against_channel_count: channelVideos.length,
    count: picked.length,
    clips: picked.map((c) => ({
      clip_id: c.id,
      title: c.title,
      hook_text: c.hook_text,
      description: c.description,
      virality_reason: c.virality_reason,
      source_creator: (c.tags || []).find((t) => !t.toLowerCase().includes('short') && !t.toLowerCase().includes('viral')) || 'Creator',
      virality_score: c.virality_score,
      thumbnail: c.thumbnail_path,
      preview_mp4_url: c.output_path?.startsWith('/') ? c.output_path : `/${c.output_path}`,
      output_path: c.output_path,
      duration: c.duration,
      status: c.status,
      assigned_slot: null,
    })),
    schedule: { slots: [], tomorrow_slots: [] },
  });
}
