import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

function getISTDate(now: Date): Date {
  // Convert the current instant to IST wall-clock parts independently of the host timezone.
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
}

async function readSchedule(baseUrl: string): Promise<any> {
  const response = await fetch(`${baseUrl}/api/v1/youtube/autopilot/schedule`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Backend schedule request failed (${response.status})`);
  return response.json();
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const forcedSlotParam = url.searchParams.get('slot');
    const forcedSlot = forcedSlotParam ? Number(forcedSlotParam) : null;
    if (forcedSlotParam && (!Number.isInteger(forcedSlot) || forcedSlot! < 1 || forcedSlot! > 3)) {
      return NextResponse.json({ success: false, error: 'slot must be 1, 2, or 3' }, { status: 400 });
    }

    const ist = getISTDate(new Date());
    const todayKey = `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(ist.getUTCDate()).padStart(2, '0')}`;
    const hhmm = ist.getUTCHours() * 100 + ist.getUTCMinutes();
    let slotNumber = forcedSlot || 0;
    if (!slotNumber) {
      if (hhmm >= 2130) slotNumber = 3;
      else if (hhmm >= 1800) slotNumber = 2;
      else if (hhmm >= 1330) slotNumber = 1;
      else {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: 'No daily peak window due yet (slots run at 13:30, 18:00, and 21:30 IST).',
          ist_time: `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`,
        });
      }
    }

    const baseUrl = backendBaseUrl();
    let schedule = await readSchedule(baseUrl);
    let todaySlots = Array.isArray(schedule.slots) ? schedule.slots : [];
    let selected = todaySlots.find((slot: any) => Number(slot.slot_number) === slotNumber);

    // Ask the backend discovery/clip worker to fill a genuinely empty slot, then reload its DB-backed lineup.
    if (!selected?.clip) {
      await fetch(`${baseUrl}/api/v1/trends/discover`, {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      schedule = await readSchedule(baseUrl);
      todaySlots = Array.isArray(schedule.slots) ? schedule.slots : [];
      selected = todaySlots.find((slot: any) => Number(slot.slot_number) === slotNumber);
    }

    if (!selected?.clip) {
      return NextResponse.json({
        success: true,
        skipped: true,
        discovery_triggered: true,
        reason: `No rendered backend clip is ready for Slot #${slotNumber}; no static or previously used clip was uploaded.`,
      }, { status: 202 });
    }

    if (selected.status === 'published' || selected.clip.status === 'published' || selected.uploaded_youtube_id) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `Slot #${slotNumber} for ${todayKey} is already marked published in the backend schedule.`,
        youtube_video_id: selected.uploaded_youtube_id || selected.clip.youtube_video_id || null,
      });
    }

    const clip = selected.clip;
    const publishResponse = await fetch(`${baseUrl}/api/v1/youtube/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clip_id: clip.id || selected.clip_id,
        title: clip.title,
        description: clip.description || clip.hook_text || clip.title,
        tags: clip.tags || ['Shorts', 'Viral', 'Trending'],
        include_attribution: true,
        privacy_status: 'public',
      }),
      signal: AbortSignal.timeout(120000),
    });
    const published = await publishResponse.json().catch(() => ({}));
    if (!publishResponse.ok) {
      return NextResponse.json({
        success: false,
        error: published.detail || published.error || `Backend upload failed (${publishResponse.status})`,
      }, { status: publishResponse.status });
    }
    if (!published.video_id) {
      return NextResponse.json({
        success: false,
        error: published.message || 'Backend did not confirm a real YouTube upload; slot remains unpublished.',
        preview_only: true,
      }, { status: 503 });
    }

    return NextResponse.json({
      success: true,
      slot: slotNumber,
      date_ist: todayKey,
      clip_id: clip.id || selected.clip_id,
      title: clip.title,
      youtube_video_id: published.video_id,
      youtube_url: published.video_url || `https://youtube.com/shorts/${published.video_id}`,
      source: 'backend_persistent_schedule',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Cron execution failed' },
      { status: 500 }
    );
  }
}
