import { NextResponse } from 'next/server';
import { INITIAL_CLIPS } from '@/lib/seedData';
import { getRecentChannelVideos, findMatchingChannelVideo } from '@/lib/youtubeDedup';
import { backendBaseUrl } from '@/lib/pipelineStore';
import { notifyTelegram } from '@/lib/telegramNotifier';
import { POST as runAutonomousPipeline } from '@/app/api/v1/autopilot/autonomous/route';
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

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const configuredSecret = process.env.CRON_SECRET;
    if (configuredSecret) {
      const authHeader = request.headers.get('authorization') || '';
      const querySecret = url.searchParams.get('secret') || '';
      if (authHeader !== `Bearer ${configuredSecret}` && querySecret !== configuredSecret) {
        return NextResponse.json({ success: false, error: 'Unauthorized cron trigger' }, { status: 401 });
      }
    }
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
    // Only skip via in-memory set when forcedSlot is not set AND we have already uploaded at least slotNumber times
    if (uploadedToday.has(`${todayKey}-slot-${slotNumber}-done`) && !forcedSlot) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `Slot #${slotNumber} already uploaded today (${todayKey}).`,
      });
    }

    // 1. Authenticate & fetch full channel upload history FIRST so ZERO duplicates ever slip through
    let accessToken: string | null = null;
    let recentOnChannel: Awaited<ReturnType<typeof getRecentChannelVideos>> = [];
    let youtubeError: string | null = null;

    try {
      accessToken = await getAccessToken();
      recentOnChannel = await getRecentChannelVideos(accessToken);
    } catch (ytAuthErr: any) {
      youtubeError = ytAuthErr?.message || 'YouTube OAuth token unavailable';
    }

    // Channel-level IST day deduplication (survives Render cold starts / restarts)
    if (accessToken && !forcedSlot) {
      const publishedTodayCount = recentOnChannel.filter((v) => {
        if (!v.publishedAt) return false;
        const pubIst = getISTDate(new Date(v.publishedAt));
        const pubKey = `${pubIst.getUTCFullYear()}-${String(pubIst.getUTCMonth() + 1).padStart(2, '0')}-${String(pubIst.getUTCDate()).padStart(2, '0')}`;
        return pubKey === todayKey;
      }).length;
      if (publishedTodayCount >= slotNumber) {
        uploadedToday.add(`${todayKey}-slot-${slotNumber}-done`);
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: `Already uploaded ${publishedTodayCount} Short(s) today (${todayKey} IST) on @salviashu02 for Slot #${slotNumber}.`,
        });
      }
    }

    // 2. Try Python backend worker if awake and holding a FRESH (non-duplicate) rendered trending clip
    try {
      const baseUrl = backendBaseUrl();
      const schedRes = await fetch(`${baseUrl}/api/v1/youtube/autopilot/schedule`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (schedRes.ok) {
        const schedule = await schedRes.json();
        const selected = (schedule?.slots || []).find((s: any) => Number(s.slot_number) === slotNumber);
        const alreadyOnChannel = selected?.clip?.title
          ? Boolean(findMatchingChannelVideo(recentOnChannel, selected.clip.title))
          : false;
        if (selected?.clip && selected.status !== 'published' && !selected.uploaded_youtube_id && !alreadyOnChannel) {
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
      1: ['stickman-cliff-story', 'clip-inc-09-heist', 'clip-inc-03-nitro', 'clip-local-01'],
      2: ['clip-trend-01-mrbeast', 'clip-speed-07-shock', 'clip-inc-04-ai', 'clip-local-02'],
      3: ['clip-inc-05-map', 'clip-inc-01-chase', 'clip-inc-02-crash', 'clip-local-03'],
    };

    const pool = slotPools[slotNumber] || slotPools[1];
    const rotatedPool = [...pool.slice(dayIndex % pool.length), ...pool.slice(0, dayIndex % pool.length)];
    const allEligibleIds = Array.from(new Set([...rotatedPool, ...INITIAL_CLIPS.map((c) => c.id)]));

    let clip = INITIAL_CLIPS.find((c) => c.id === rotatedPool[0]) || INITIAL_CLIPS[0];
    let foundFresh = !accessToken;
    if (accessToken) {
      for (const candidateId of allEligibleIds) {
        const candidate = INITIAL_CLIPS.find((c) => c.id === candidateId);
        if (!candidate) continue;
        if (!resolveMp4Path(candidate.output_path, candidate.id)) continue;
        if (!findMatchingChannelVideo(recentOnChannel, candidate.title)) {
          clip = candidate;
          foundFresh = true;
          break;
        }
      }
    }

    if (!foundFresh) {
      let autonomousResult: any = null;
      try {
        const autoRes = await runAutonomousPipeline(
          new Request('http://localhost/api/v1/autopilot/autonomous', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ region: 'IN' }),
          })
        );
        if (autoRes.ok) {
          autonomousResult = await autoRes.json().catch(() => null);
        }
      } catch {}

      uploadedToday.add(dedupeKey);
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `All static pool clips are already uploaded on @salviashu02. Triggered fresh Agent-Reach trend ingest instead of duplicate upload.`,
        autonomous_ingest: autonomousResult,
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

    if (youtubeUrl) {
      uploadedToday.add(dedupeKey);
      await notifyTelegram({
        title: clip.title,
        clipId: clip.id,
        youtubeUrl,
        statusLabel: `Slot #${slotNumber} Published (YT)`,
      });
    }

    return NextResponse.json({
      success: Boolean(youtubeUrl),
      slot: slotNumber,
      date_ist: todayKey,
      clip_id: clip.id,
      title: clip.title,
      youtube_video_id: videoId,
      youtube_url: youtubeUrl,
      youtube_error: youtubeError,
      source: 'direct_nextjs_autopilot',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Cron execution failed' },
      { status: 500 }
    );
  }
}
