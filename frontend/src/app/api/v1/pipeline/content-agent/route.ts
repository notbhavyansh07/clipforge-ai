import { NextResponse } from 'next/server';
import { getRecentChannelVideos } from '@/lib/youtubeDedup';
import { INITIAL_CLIPS } from '@/lib/seedData';
import { recordPipelineDecision, getPipelineDecisions } from '@/lib/pipelineStore';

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
      signal: AbortSignal.timeout(4000),
    });
    const data = await res.json();
    return res.ok && data.access_token ? data.access_token : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const token = await getAccessToken();
  let outliersCount = 15;
  let hits: Array<{ videoId: string; title: string; views: number; remakes: string[] }> = [];
  let lessons: string[] = [];
  let checkedCount = 0;

  // Build Hook Bank from proven high-virality clips
  const hookBank = INITIAL_CLIPS.filter((c) => Boolean(c.hook_text))
    .slice(0, 18)
    .map((c) => ({
      clip_id: c.id,
      hook: c.hook_text,
      virality_score: c.virality_score,
    }));

  if (token) {
    try {
      // 1. Live outlier count from YouTube mostPopular
      const trendRes = await fetch(
        'https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&regionCode=IN&videoCategoryId=20&maxResults=15',
        { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000) }
      );
      if (trendRes.ok) {
        const trendData = await trendRes.json();
        outliersCount = (trendData?.items || []).length || 15;
      }

      // 2. 3-Day Analytics Hit vs Flop Loop on @salviashu02
      const recent = await getRecentChannelVideos(token);
      const ids = recent.slice(0, 10).map((v) => v.videoId).filter(Boolean);
      if (ids.length > 0) {
        const statsRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(ids.join(','))}`,
          { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) }
        );
        if (statsRes.ok) {
          const statsData = await statsRes.json();
          const items = statsData?.items || [];
          checkedCount = items.length;
          for (const item of items) {
            const views = Number(item?.statistics?.viewCount || 0);
            const title = item?.snippet?.title || '';
            if (views >= 1000) {
              recordPipelineDecision(`yt:${item.id}`, 'hit', `${views} views — replicate "${title.slice(0, 40)}"`);
              hits.push({
                videoId: item.id,
                title,
                views,
                remakes: [
                  `WAIT FOR THE EXACT MOMENT: ${title.slice(0, 28)}`,
                  `NO ONE EXPECTED THIS: ${title.slice(0, 28)}`,
                  `HOW DID HE SURVIVE THIS?! ${title.slice(0, 24)}`,
                ],
              });
            } else if (views < 300) {
              recordPipelineDecision(`yt:${item.id}`, 'avoid', `${views} views — sharpen 0-2s hook`);
              lessons.push(`Low initial velocity (${views} views) on "${title.slice(0, 42)}" — sharpen 0–2s hook & keep title <55 chars.`);
            }
          }
        }
      }
    } catch {}
  }

  return NextResponse.json({
    success: true,
    pipeline: {
      research_outliers: outliersCount,
      hook_bank_count: hookBank.length,
      content_map_proven: INITIAL_CLIPS.length,
      frame_qa_mode: '36-frame contact sheet + 1080x1920 60fps check',
      telegram_configured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
      analytics_checked: checkedCount,
      hits_count: hits.length,
      lessons_count: lessons.length,
    },
    hook_bank: hookBank.slice(0, 6),
    hits: hits.slice(0, 5),
    lessons: lessons.slice(0, 5),
    decision_memory: getPipelineDecisions().slice(0, 12),
  });
}
