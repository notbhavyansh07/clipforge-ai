import { NextResponse } from 'next/server';

function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    try {
      const { backendBaseUrl } = await import('@/lib/pipelineStore');
      const backend = await fetch(`${backendBaseUrl()}/api/v1/videos/ingest/url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      if (backend.ok) {
        return NextResponse.json(await backend.json());
      }
    } catch {}

    const {
      url = '',
      has_permission = true,
      creator_name,
      creator_url,
      is_live = false,
    } = body;

    const ytId = extractYouTubeId(url);
    let title = url.toLowerCase().includes('gta')
      ? 'GTA VI Livestream Ingest'
      : 'Imported Viral Stream';
    let resolvedCreator = creator_name || 'Creator';
    let resolvedVia = 'default';

    if (ytId) {
      try {
        const oembedRes = await fetch(
          `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${ytId}&format=json`,
          { signal: AbortSignal.timeout(3500) }
        );
        if (oembedRes.ok) {
          const info = await oembedRes.json();
          if (info.title) {
            title = info.title;
            resolvedVia = 'youtube_oembed';
          }
          if ((!creator_name || creator_name === 'Creator') && info.author_name) {
            resolvedCreator = info.author_name;
          }
        }
      } catch {}

      if (resolvedVia === 'default') {
        try {
          const watchRes = await fetch(`https://www.youtube.com/watch?v=${ytId}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ClipForge-AgentReach/1.0)' },
            signal: AbortSignal.timeout(4000),
          });
          if (watchRes.ok) {
            const html = await watchRes.text();
            const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
            const ownerMatch = html.match(/"ownerChannelName":"([^"]+)"/);
            if (titleMatch?.[1]) {
              title = titleMatch[1].replace(/\s*-\s*YouTube\s*$/i, '').trim();
              resolvedVia = 'youtube_watch_fallback';
            }
            if ((!creator_name || creator_name === 'Creator') && ownerMatch?.[1]) {
              resolvedCreator = ownerMatch[1];
            }
          }
        } catch {}
      }
    } else if (url.startsWith('http')) {
      try {
        const jinaRes = await fetch(`https://r.jina.ai/${url}`, {
          signal: AbortSignal.timeout(4500),
        });
        if (jinaRes.ok) {
          const md = await jinaRes.text();
          const titleLine = md.match(/^Title:\s*(.+)$/m);
          if (titleLine?.[1]) {
            title = titleLine[1].trim().slice(0, 120);
            resolvedVia = 'jina_reader';
          }
        }
      } catch {}
    }

    const newVideo = {
      id: `vid-${Date.now()}`,
      title,
      source_type: ytId ? 'youtube' : 'url',
      source_url: url,
      duration: 180,
      fps: 60,
      width: 1920,
      height: 1080,
      has_permission: Boolean(has_permission),
      creator_name: resolvedCreator,
      creator_url: creator_url || (ytId ? `https://www.youtube.com/watch?v=${ytId}` : url),
      status: 'ready',
      is_live: Boolean(is_live),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    return NextResponse.json(newVideo);
  } catch (error: any) {
    return NextResponse.json(
      { detail: error.message || 'Failed to ingest URL' },
      { status: 500 }
    );
  }
}
