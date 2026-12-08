import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Generates real MP3 speech audio for Studio 3D WebM export muxing.
 * Tries Voicebox first if configured, then falls back to Google Translate TTS MP3 stream.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const text = String(body?.text || '').trim();
    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    const q = encodeURIComponent(text.slice(0, 200));
    const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=${q}`;
    const res = await fetch(ttsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json({ error: `TTS upstream ${res.status}` }, { status: 502 });
    }

    const buf = Buffer.from(await res.arrayBuffer());
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'TTS generation failed' }, { status: 500 });
  }
}
