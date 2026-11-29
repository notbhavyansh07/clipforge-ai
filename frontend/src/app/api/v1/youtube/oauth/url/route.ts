import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const response = await fetch(`${backendBaseUrl()}/api/v1/youtube/oauth/url`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const payload = await response.json().catch(() => ({}));
    return NextResponse.json(payload, { status: response.status });
  } catch (error: any) {
    return NextResponse.json(
      { configured: false, authorization_url: null, message: error?.message || 'Backend OAuth service is unavailable.' },
      { status: 502 }
    );
  }
}
