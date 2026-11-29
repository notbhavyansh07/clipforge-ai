import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

// Render warmup endpoint: called by GitHub Actions every 10 min to prevent cold starts
export async function GET() {
  let backend: any = { status: 'unreachable' };
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/warmup`, { signal: AbortSignal.timeout(4000) });
    if (res.ok) backend = await res.json();
  } catch {}

  return NextResponse.json({
    status: 'warm',
    timestamp: new Date().toISOString(),
    message: 'ClipForge server is alive and warm 🔥',
    uptime_seconds: Math.floor(process.uptime()),
    memory_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    backend,
  });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}
