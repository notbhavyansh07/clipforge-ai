import { NextResponse } from 'next/server';
import { INITIAL_CLIPS } from '@/lib/seedData';
import { getRecentChannelVideos, findMatchingChannelVideo } from '@/lib/youtubeDedup';
import { backendBaseUrl } from '@/lib/pipelineStore';
import { notifyTelegram } from '@/lib/telegramNotifier';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const uploadedToday = new Set<string>();

function getISTDate(now: Date): Date {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
}

async function getAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN must be configured.');
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth token refresh failed: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

function resolveMp4Path(outputPath?: string | null, clipId?: string): string | null {
  const names = [
    ...(outputPath ? [path.basename(outputPath)] : []),
    ...(clipId ? [`${clipId}.mp4`] : []),
  ];
  const dirs = [
    path.join(process.cwd(), 'public', 'clips'),
    path.join(process.cwd(), 'frontend', 'public', 'clips'),
    path.join(process.cwd(), 'clips'),
  ];
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return full;
    }
  }
  return null;
}

async function uploadShortDirect(
  accessToken: string,
  filePath: string,
  title: string,
  description: string,
  tags: string[]
): Promise<string> {
  const fileSize = fs.statSync(filePath).size;
  const shortsTitle = (title.includes('#Shorts') ? title : `${title} #Shorts`).slice(0, 100);
  const shortsTags = Array.from(
    new Set([...tags.map((t) => t.replace(/^#/, '')), 'Shorts', 'shorts', 'Short', 'Viral', 'Gaming', 'FYP'])
  ).slice(0, 15);
  const shortsDescription = `${description}\n\n#Shorts #shorts #Viral #FYP #Gaming\n\nSubscribe for daily viral Shorts! 🚀`.slice(0, 5000);

  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'video/mp4',
        'X-Upload-Content-Length': String(fileSize),
      },
      body: JSON.stringify({
        snippet: {
          title: shortsTitle,
          description: shortsDescription,
          tags: shortsTags,
          categoryId: '20',
          defaultLanguage: 'en',
        },
        status: {
          privacyStatus: 'public',
          selfDeclaredMadeForKids: false,
          madeForKids: false,
        },
      }),
    }
  );

  if (!initRes.ok) {
    throw new Error(`YouTube upload init failed: ${initRes.status} ${await initRes.text()}`);
  }

  const locationUrl = initRes.headers.get('location');
  if (!locationUrl) throw new Error('Missing resumable upload location header');

  const buffer = fs.readFileSync(filePath);
  const uploadRes = await fetch(locationUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(fileSize),
    },
    body: buffer,
  });

  const data = await uploadRes.json();
  if (!uploadRes.ok || !data.id) {
    throw new Error(`YouTube upload failed: ${JSON.stringify(data)}`);
  }
  return data.id;
}

async function crossPostInstagramReel(
  videoPublicUrl: string,
  caption: string
): Promise<{ published: boolean; mediaId?: string; reason?: string }> {
  const igToken = process.env.INSTAGRAM_ACCESS_TOKEN;
  const igAccountId = process.env.INSTAGRAM_ACCOUNT_ID;
  if (!igToken || !igAccountId) {
    return { published: false, reason: 'INSTAGRAM_ACCESS_TOKEN or INSTAGRAM_ACCOUNT_ID not configured on Render' };
  }

  try {
    const createRes = await fetch(`https://graph.facebook.com/v21.0/${igAccountId}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        media_type: 'REELS',
        video_url: videoPublicUrl,
        caption,
        share_to_feed: true,
        access_token: igToken,
      }),
    });
    const createData = await createRes.json().catch(() => ({}));
    const creationId = createData?.id;
    if (!creationId) {
      return { published: false, reason: createData?.error?.message || 'IG media container failed' };
    }

    // Poll until FINISHED (up to 45s)
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const statusRes = await fetch(
        `https://graph.facebook.com/v21.0/${creationId}?fields=status_code&access_token=${encodeURIComponent(igToken)}`
      );
      const statusData = await statusRes.json().catch(() => ({}));
      if (statusData?.status_code === 'FINISHED') break;
      if (statusData?.status_code === 'ERROR') {
        return { published: false, reason: 'IG video processing error' };
      }
    }

    const pubRes = await fetch(`https://graph.facebook.com/v21.0/${igAccountId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: creationId, access_token: igToken }),
    });
    const pubData = await pubRes.json().catch(() => ({}));
    return pubData?.id
      ? { published: true, mediaId: String(pubData.id) }
      : { published: false, reason: pubData?.error?.message || 'IG media_publish failed' };
  } catch (err: any) {
    return { published: false, reason: err?.message || 'IG cross-post error' };
  }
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
    const dayIndex = Math.floor(ist.getTime() / 86400000);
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

    const dedupeKey = `${todayKey}-slot-${slotNumber}`;
    if (uploadedToday.has(dedupeKey) && !forcedSlot) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `Slot #${slotNumber} already uploaded today (${todayKey}).`,
      });
    }

    // 1. Try Python backend worker if awake and holding a newly rendered trending clip
    try {
      const baseUrl = backendBaseUrl();
      const schedRes = await fetch(`${baseUrl}/api/v1/youtube/autopilot/schedule`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (schedRes.ok) {
        const schedule = await schedRes.json();
        const selected = (schedule?.slots || []).find((s: any) => Number(s.slot_number) === slotNumber);
        if (selected?.clip && selected.status !== 'published' && !selected.uploaded_youtube_id) {
          const pubRes = await fetch(`${baseUrl}/api/v1/youtube/upload`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clip_id: selected.clip.id || selected.clip_id,
              title: selected.clip.title,
              description: selected.clip.description || selected.clip.hook_text || selected.clip.title,
              tags: selected.clip.tags || ['Shorts', 'Viral', 'Trending'],
              include_attribution: true,
              privacy_status: 'public',
            }),
            signal: AbortSignal.timeout(45000),
          });
          if (pubRes.ok) {
            const published = await pubRes.json().catch(() => ({}));
            if (published?.video_id) {
              uploadedToday.add(dedupeKey);
              return NextResponse.json({
                success: true,
                slot: slotNumber,
                date_ist: todayKey,
                clip_id: selected.clip.id || selected.clip_id,
                title: selected.clip.title,
                youtube_video_id: published.video_id,
                youtube_url: published.video_url || `https://youtube.com/shorts/${published.video_id}`,
                source: 'backend_persistent_schedule',
              });
            }
          }
        }
      }
    } catch {}

    // 2. Direct Next.js YouTube Upload (uses GOOGLE_REFRESH_TOKEN + channel deduplication)
    let accessToken: string | null = null;
    let recentOnChannel: Awaited<ReturnType<typeof getRecentChannelVideos>> = [];
    let youtubeError: string | null = null;

    try {
      accessToken = await getAccessToken();
      recentOnChannel = await getRecentChannelVideos(accessToken);
    } catch (ytAuthErr: any) {
      youtubeError = ytAuthErr?.message || 'YouTube OAuth token unavailable';
    }

    let liveTrendTitle: string | null = null;
    if (accessToken) {
      try {
        const trendRes = await fetch(
          'https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&regionCode=IN&videoCategoryId=20&maxResults=5',
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(4000),
          }
        );
        if (trendRes.ok) {
          const trendData = await trendRes.json();
          const firstTrend = trendData?.items?.[dayIndex % Math.max(1, (trendData?.items || []).length)];
          if (firstTrend?.snippet?.title) liveTrendTitle = firstTrend.snippet.title;
        }
      } catch {}
    }

    const slotPools: Record<number, string[]> = {
      1: ['clip-inc-10-graphics', 'clip-inc-08-ai', 'clip-inc-07-shootout', 'clip-inc-11-stunt', 'clip-inc-02-chase', 'clip-inc-06-freakout', 'clip-tomorrow-carry-heist'],
      2: ['clip-speed-robotdog', 'clip-speed-08-deskslam', 'clip-speed-07-shock', 'clip-speed-05-jumpscare', 'clip-tomorrow-speed-ronaldo', 'clip-speed-01-crash'],
      3: ['stickman-cliff-story', 'clip-tomorrow-trend-yacht', 'clip-trend-01-mrbeast', 'clip-trend-mrbeast-squid'],
    };

    const pool = slotPools[slotNumber] || slotPools[1];
    const rotatedPool = [...pool.slice(dayIndex % pool.length), ...pool.slice(0, dayIndex % pool.length)];

    let clip = INITIAL_CLIPS.find((c) => c.id === rotatedPool[0]) || INITIAL_CLIPS[0];
    let foundFresh = !accessToken;
    if (accessToken) {
      for (const candidateId of rotatedPool) {
        const candidate = INITIAL_CLIPS.find((c) => c.id === candidateId);
        if (!candidate) continue;
        if (!findMatchingChannelVideo(recentOnChannel, candidate.title)) {
          clip = candidate;
          foundFresh = true;
          break;
        }
      }
    }

    if (!foundFresh && !forcedSlot) {
      uploadedToday.add(dedupeKey);
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `All clips in Slot #${slotNumber} pool are already uploaded on @salviashu02.`,
      });
    }

    const mp4Path = resolveMp4Path(clip.output_path, clip.id);
    if (!mp4Path) {
      return NextResponse.json({ success: false, error: `Media file not found for ${clip.id}` }, { status: 404 });
    }

    const viralHashtags = Array.from(
      new Set([...(clip.tags || []), '#Shorts', '#Viral', '#Trending', '#Gaming', '#FYP'])
    ).slice(0, 10);

    const seoDescription = [
      clip.hook_text ? `🔥 ${clip.hook_text}` : '',
      clip.description || clip.title,
      liveTrendTitle ? `📈 Trending Radar: ${liveTrendTitle}` : '',
      '',
      'Subscribe for daily viral Shorts! 🚀',
      viralHashtags.map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' '),
    ]
      .filter(Boolean)
      .join('\n');

    let videoId: string | null = null;
    let youtubeUrl: string | null = null;
    if (accessToken) {
      try {
        videoId = await uploadShortDirect(
          accessToken,
          mp4Path,
          clip.title,
          seoDescription,
          viralHashtags.map((t) => t.replace(/^#/, ''))
        );
        youtubeUrl = `https://youtube.com/shorts/${videoId}`;
      } catch (ytUploadErr: any) {
        youtubeError = ytUploadErr?.message || 'YouTube upload failed';
      }
    }

    // Cross-post the exact same clip simultaneously to @stickmantaleshq on Instagram Reels
    const fileName = path.basename(mp4Path);
    const publicHost = (process.env.NEXT_PUBLIC_SITE_URL || 'https://clipforge-frontend-04i1.onrender.com').replace(/\/$/, '');
    const igResult = await crossPostInstagramReel(`${publicHost}/clips/${fileName}`, seoDescription);

    if (youtubeUrl || igResult.published) {
      uploadedToday.add(dedupeKey);
      await notifyTelegram({
        title: clip.title,
        clipId: clip.id,
        youtubeUrl: youtubeUrl || `${publicHost}/clips/${fileName}`,
        statusLabel:
          youtubeUrl && igResult.published
            ? `Slot #${slotNumber} Published (YT + IG)`
            : youtubeUrl
            ? `Slot #${slotNumber} Published (YT)`
            : `Slot #${slotNumber} Published (IG)`,
      });
    }

    return NextResponse.json({
      success: Boolean(youtubeUrl || igResult.published),
      slot: slotNumber,
      date_ist: todayKey,
      clip_id: clip.id,
      title: clip.title,
      youtube_video_id: videoId,
      youtube_url: youtubeUrl,
      youtube_error: youtubeError,
      instagram_published: igResult.published,
      instagram_media_id: igResult.mediaId || null,
      instagram_note: igResult.reason || null,
      source: 'direct_nextjs_autopilot',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Cron execution failed' },
      { status: 500 }
    );
  }
}
