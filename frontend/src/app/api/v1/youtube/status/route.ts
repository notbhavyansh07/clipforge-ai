import { NextResponse } from 'next/server';
import { backendBaseUrl } from '@/lib/pipelineStore';

export const dynamic = 'force-dynamic';

function getCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function GET(request: Request) {
  const cookieRefreshToken = getCookie(request, 'clipforge_yt_rt');
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const envToken = process.env.GOOGLE_REFRESH_TOKEN;
  const oauthConfigured = Boolean(clientId && clientSecret);
  const oauthReady = Boolean(oauthConfigured && (envToken || cookieRefreshToken));

  try {
    const response = await fetch(`${backendBaseUrl()}/api/v1/youtube/status`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) {
      const payload = await response.json().catch(() => null);
      if (payload && payload.oauth_ready) {
        return NextResponse.json(payload);
      }
    }
  } catch {}

  return NextResponse.json({
    connected: oauthReady,
    oauth_configured: oauthConfigured,
    oauth_ready: oauthReady,
    env_token_configured: Boolean(envToken),
    channel_title: oauthReady ? '@salviashu02' : null,
  });
}
