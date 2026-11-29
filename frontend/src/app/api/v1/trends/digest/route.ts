import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';
import { INITIAL_CLIPS } from '@/lib/seedData';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/trends/digest`, {
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.clips)) {
        return NextResponse.json(data);
      }
    }
  } catch {}

  const trending = INITIAL_CLIPS.filter(
    (c) =>
      c.video_id === 'vid-trending-daily-viral' ||
      (c.id || '').includes('trend') ||
      (c.tags || []).some((t) => String(t).toLowerCase().includes('viral'))
  ).slice(0, 12);

  return NextResponse.json({
    success: true,
    source: 'seed_fallback',
    count: trending.length,
    clips: trending.map((c) => ({
      clip_id: c.id,
      title: c.title,
      hook_text: c.hook_text,
      source_creator: (c.tags || [])[0] || 'Creator',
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
