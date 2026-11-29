import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const response = await fetch(`${backendBaseUrl()}/api/v1/youtube/status`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const payload = await response.json().catch(() => ({}));
    return NextResponse.json(payload, { status: response.status });
  } catch (error: any) {
    return NextResponse.json(
      {
        connected: false,
        oauth_ready: false,
        env_token_configured: false,
        channel_title: null,
        error: error?.message || 'Backend YouTube status is unavailable.',
      },
      { status: 502 }
    );
  }
}
