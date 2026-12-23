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
  const candidates = Array.from(
    new Set([cookieRefreshToken, envToken].filter((t): t is string => Boolean(t && t.trim())))
  );

  let oauthReady = false;
  let tokenExpired = false;
  let tokenError: string | null = null;

  if (oauthConfigured && candidates.length > 0) {
    for (const candidateToken of candidates) {
      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId!,
            client_secret: clientSecret!,
            refresh_token: candidateToken,
            grant_type: 'refresh_token',
          }),
          cache: 'no-store',
          signal: AbortSignal.timeout(4000),
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (tokenRes.ok && tokenData?.access_token) {
          oauthReady = true;
          tokenExpired = false;
          tokenError = null;
          break;
        }
        tokenExpired = tokenData?.error === 'invalid_grant';
        tokenError = tokenData?.error_description || tokenData?.error || 'Refresh token invalid or expired';
      } catch {
        // Transient network check failure: fall back to configured state
        oauthReady = true;
        break;
      }
    }
  }

  if (oauthReady) {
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
  }

  return NextResponse.json({
    connected: oauthReady,
    oauth_configured: oauthConfigured,
    oauth_ready: oauthReady,
    env_token_configured: Boolean(envToken),
    token_expired: tokenExpired,
    error: tokenError,
    channel_title: oauthReady ? '@salviashu02' : null,
  });
}
