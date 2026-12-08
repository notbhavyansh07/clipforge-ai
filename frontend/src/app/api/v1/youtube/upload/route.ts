import { NextResponse } from 'next/server';
import { INITIAL_CLIPS } from '@/lib/seedData';
import { getRecentChannelVideos, findMatchingChannelVideo, normalizeVideoTitle } from '@/lib/youtubeDedup';
import { appendHistory, backendBaseUrl, getClipUpload, markClipUploaded } from '@/lib/pipelineStore';
import fs from 'fs';
import path from 'path';

function getCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function getGoogleAccessToken(overrideRefreshToken?: string | null): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const candidates = [overrideRefreshToken, process.env.GOOGLE_REFRESH_TOKEN].filter(
    (t): t is string => Boolean(t && t.trim())
  );

  if (!clientId || !clientSecret || candidates.length === 0) {
    throw new Error('Google OAuth credentials not configured in environment (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).');
  }

  let lastError = 'Google token exchange failed';
  for (const refreshToken of candidates) {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    const data = await res.json();
    if (res.ok && data.access_token) {
      return data.access_token;
    }
    lastError = `Google token exchange failed: ${JSON.stringify(data)}`;
  }

  throw new Error(lastError);
}

function findClipFile(clipId: string, outputPath?: string | null): { fullPath: string; fileName: string } | null {
  const candidateNames = [
    ...(outputPath ? [path.basename(outputPath)] : []),
    `${clipId}.mp4`,
    `${clipId}.MP4`,
  ];

  const searchDirs = [
    path.join(process.cwd(), 'public', 'clips'),
    path.join(process.cwd(), 'frontend', 'public', 'clips'),
    path.join(process.cwd(), 'clips'),
    path.join(process.cwd(), '..', 'clips'),
  ];

  for (const dir of searchDirs) {
    for (const name of candidateNames) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) {
        return { fullPath: full, fileName: name };
      }
    }
  }

  // Also check if directory contains partial match
  for (const dir of searchDirs) {
    if (fs.existsSync(dir)) {
      try {
        const files = fs.readdirSync(dir);
        const match = files.find((f) => f.includes(clipId) && f.endsWith('.mp4'));
        if (match) {
          return { fullPath: path.join(dir, match), fileName: match };
        }
      } catch {}
    }
  }

  return null;
}

async function uploadToYouTube(
  filePath: string,
  title: string,
  description: string,
  tags: string[],
  refreshTokenOverride?: string | null
): Promise<string> {
  const token = await getGoogleAccessToken(refreshTokenOverride);
  const fileStats = fs.statSync(filePath);
  const fileSize = fileStats.size;

  // Force Shorts classification: title must have #Shorts, tags must include 'shorts'
  const shortsTitle = (title.includes('#Shorts') ? title : `${title} #Shorts`).slice(0, 100);
  const shortsTags = Array.from(new Set([...tags.map(t => t.replace(/^#/, '')), 'Shorts', 'shorts', 'Short', 'Viral', 'Gaming', 'FYP'])).slice(0, 15);
  const shortsDescription = `${description}\n\n#Shorts #shorts #Viral #FYP #Gaming\n\nSubscribe for daily viral Shorts! 🚀`.slice(0, 5000);

  const metadata = {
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
  };

  // Step 1: Resumable upload init
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(fileSize),
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`YouTube init failed: ${initRes.status} ${errText}`);
  }

  const locationUrl = initRes.headers.get("location");
  if (!locationUrl) {
    throw new Error("No location header returned by YouTube");
  }

  // Step 2: Upload file bytes
  const buffer = fs.readFileSync(filePath);
  const uploadRes = await fetch(locationUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(fileSize),
    },
    body: buffer,
  });

  const uploadData = await uploadRes.json();
  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(`YouTube video upload failed: ${JSON.stringify(uploadData)}`);
  }

  return uploadData.id;
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const {
      clip_id,
      title = '🔥 Insane Gaming Moment #Shorts',
      description = '',
      tags = ['Shorts', 'Viral'],
    } = payload;

    const clipIndex = INITIAL_CLIPS.findIndex((c) => c.id === clip_id);
    const existing = clipIndex !== -1 ? INITIAL_CLIPS[clipIndex] : null;

    // For non-seed clips, try backend first, then fall back to local MP4 + direct OAuth upload
    if (!existing) {
      try {
        const backendResponse = await fetch(`${backendBaseUrl()}/api/v1/youtube/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(8000),
        });
        if (backendResponse.ok) {
          const backendPayload = await backendResponse.json().catch(() => null);
          if (backendPayload?.video_id || backendPayload?.youtube_video_id) {
            return NextResponse.json(backendPayload, { status: backendResponse.status });
          }
        }
      } catch {}
    }

    const fallbackOutput = existing?.output_path || payload.output_path || null;
    const fileInfo = findClipFile(clip_id, fallbackOutput);
    const fileName = fileInfo ? fileInfo.fileName : `${clip_id}.mp4`;
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.RENDER_EXTERNAL_URL ||
      'https://clipforge-frontend-04i1.onrender.com';
    const publicVideoUrl = `${appUrl.replace(/\/$/, '')}/clips/${fileName}`;

    let ytId: string | null = null;
    let ytError: string | null = null;
    let ytSuccess = false;
    let uploadedToChannel = false;

    // Server-side deduplication check: If this exact clip file was uploaded recently, return existing ID
    const dedupKey = fileInfo?.fullPath || clip_id;
    const persistedUpload = getClipUpload(dedupKey);
    if (persistedUpload) {
      ytId = persistedUpload.ytId;
      ytSuccess = true;
      uploadedToChannel = true;
    }

    // 1. YouTube Upload Execution (Real OAuth Only — never fake with another creator's video)
    const cookieRefreshToken = getCookie(request, 'clipforge_yt_rt');
    const hasRefreshToken = Boolean(process.env.GOOGLE_REFRESH_TOKEN || cookieRefreshToken);
    if (!uploadedToChannel) {
      if (!hasRefreshToken) {
        ytError = 'YouTube OAuth not authorized yet. Click "Authorize Real YouTube Upload" to post to @salviashu02.';
      } else if (fileInfo && fs.existsSync(fileInfo.fullPath)) {
        try {
          const finalTitle = title.includes('#Shorts') ? title : `${title} #Shorts`;
          // Check real YouTube channel history so we never upload duplicate Shorts
          const accessToken = await getGoogleAccessToken(cookieRefreshToken);
          const recentOnChannel = await getRecentChannelVideos(accessToken);
          const duplicateOnChannel = findMatchingChannelVideo(recentOnChannel, finalTitle);

          if (duplicateOnChannel) {
            ytId = duplicateOnChannel.videoId;
            ytSuccess = true;
            uploadedToChannel = true;
            markClipUploaded(dedupKey, { ytId, timestamp: Date.now(), title: finalTitle, clipId: clip_id });
          } else {
            ytId = await uploadToYouTube(fileInfo.fullPath, finalTitle, description, tags, cookieRefreshToken);
            ytSuccess = true;
            uploadedToChannel = true;
            if (ytId) {
              markClipUploaded(dedupKey, { ytId, timestamp: Date.now(), title: finalTitle, clipId: clip_id });
              appendHistory({
                clip_id,
                normalized_title: normalizeVideoTitle(finalTitle),
                output_path: fileInfo.fullPath,
                uploaded_youtube_id: ytId,
              });
            }
          }
        } catch (err: any) {
          console.error('[YouTube Upload Error]:', err.message);
          ytError = err.message;
        }
      } else {
        ytError = `Rendered video file not found for clip ${clip_id}.`;
      }
    }

    const ytUrl = ytId ? `https://youtube.com/shorts/${ytId}` : null;

    // Update in-memory seed data ONLY if genuinely uploaded to user's channel
    if (existing && uploadedToChannel && ytId) {
      existing.status = 'published';
      existing.youtube_video_id = ytId;
      existing.youtube_publish_time = new Date().toISOString();
      if (title) existing.title = title;
      if (description) existing.description = description;
      if (tags && Array.isArray(tags)) existing.tags = tags;
    }

    return NextResponse.json({
      success: uploadedToChannel,
      preview_only: !uploadedToChannel,
      message: uploadedToChannel
        ? `Clip uploaded to your YouTube channel (@salviashu02)!`
        : ytError || 'Preview mode: authorize YouTube OAuth to upload to @salviashu02.',
      youtube: {
        success: ytSuccess,
        uploaded_to_channel: uploadedToChannel,
        preview_only: !uploadedToChannel,
        video_id: ytId,
        url: ytUrl,
        preview_url: publicVideoUrl,
        error: ytError,
      },
      youtube_video_id: ytId,
      youtube_url: ytUrl,
      preview_url: publicVideoUrl,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Publishing failed' },
      { status: 500 }
    );
  }
}
