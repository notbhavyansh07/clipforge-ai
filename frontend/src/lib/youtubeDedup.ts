/**
 * Shared YouTube channel deduplication helpers.
 * Queries the authenticated channel's uploads playlist to prevent duplicate uploads
 * even across server restarts or multiple browser sessions.
 */

export interface ChannelVideoItem {
  videoId: string;
  title: string;
  publishedAt: string;
}

/** Shared Google OAuth2 access token refresher using GOOGLE_REFRESH_TOKEN. */
export async function getGoogleAccessToken(timeoutMs: number = 5000): Promise<string | null> {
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
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json();
    return res.ok && data.access_token ? data.access_token : null;
  } catch {
    return null;
  }
}

export function normalizeVideoTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/#shorts?/gi, '')
    .replace(/\bishowspeed\b/g, 'speed')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getRecentChannelVideos(accessToken: string): Promise<ChannelVideoItem[]> {
  try {
    const chanRes = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!chanRes.ok) return [];
    const chanData = await chanRes.json();
    const uploadsPlaylistId = chanData?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsPlaylistId) return [];

    const collected: ChannelVideoItem[] = [];
    let pageToken: string | undefined = undefined;
    for (let page = 0; page < 4; page++) {
      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      const listRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(
          uploadsPlaylistId
        )}&maxResults=50${pageParam}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!listRes.ok) break;
      const listData = await listRes.json();
      const items = Array.isArray(listData?.items) ? listData.items : [];
      for (const item of items) {
        const videoId = item?.snippet?.resourceId?.videoId || '';
        const title = item?.snippet?.title || '';
        const publishedAt = item?.snippet?.publishedAt || '';
        if (videoId && title) {
          collected.push({ videoId, title, publishedAt });
        }
      }
      pageToken = listData?.nextPageToken;
      if (!pageToken) break;
    }

    return collected;
  } catch {
    return [];
  }
}

export function findMatchingChannelVideo(
  channelVideos: ChannelVideoItem[],
  candidateTitle: string
): ChannelVideoItem | null {
  const target = normalizeVideoTitle(candidateTitle);
  if (!target) return null;
  const targetTokens = new Set(target.split(' ').filter((w) => w.length >= 3));

  return (
    channelVideos.find((v) => {
      const existing = normalizeVideoTitle(v.title);
      if (existing === target || (target.length > 12 && existing.includes(target))) {
        return true;
      }
      if (targetTokens.size >= 3) {
        const existingTokens = new Set(existing.split(' ').filter((w) => w.length >= 3));
        let overlap = 0;
        targetTokens.forEach((t) => {
          if (existingTokens.has(t)) overlap++;
        });
        if (overlap >= 3 || overlap / targetTokens.size >= 0.45) return true;
      }
      return false;
    }) || null
  );
}
