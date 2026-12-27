import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/youtube/autopilot/schedule`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      return NextResponse.json(await res.json());
    }
  } catch {}

  return NextResponse.json({
    success: true,
    persistent_schedule: false,
    source: 'nextjs_schedule_fallback',
    slots: [
      { slot_number: 1, target_time_ist: '13:30 IST', status: 'scheduled' },
      { slot_number: 2, target_time_ist: '18:00 IST', status: 'scheduled' },
      { slot_number: 3, target_time_ist: '21:30 IST', status: 'scheduled' },
    ],
  });
}
