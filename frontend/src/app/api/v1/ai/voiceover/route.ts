import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Voicebox (jamiepine/voicebox) AI Voice Studio integration.
 * Connects to VOICEBOX_URL (default http://127.0.0.1:17493) for Qwen3-TTS cloned voiceovers,
 * and returns a clean fallback signal when Voicebox is not running locally.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const text = String(body?.text || '').trim();
    const style = String(body?.style || 'hype');
    const voiceboxUrl = (process.env.VOICEBOX_URL || 'http://127.0.0.1:17493').replace(/\/$/, '');

    if (!text) {
      return NextResponse.json({ success: false, error: 'Text is required' }, { status: 400 });
    }

    try {
      let profileId = process.env.VOICEBOX_PROFILE_ID || body?.profile_id || '';
      if (!profileId) {
        const profRes = await fetch(`${voiceboxUrl}/profiles`, {
          signal: AbortSignal.timeout(2000),
        });
        if (profRes.ok) {
          const profiles = await profRes.json();
          if (Array.isArray(profiles) && profiles.length > 0) {
            profileId = profiles[0].id;
          }
        }
      }

      if (profileId) {
        const genRes = await fetch(`${voiceboxUrl}/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile_id: profileId,
            text,
            language: 'en',
            instruct: style === 'trailer' ? 'deep dramatic trailer voice' : 'high energy viral creator',
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (genRes.ok) {
          const buf = Buffer.from(await genRes.arrayBuffer());
          return NextResponse.json({
            success: true,
            provider: 'voicebox',
            audio_base64: buf.toString('base64'),
            mime_type: genRes.headers.get('content-type') || 'audio/wav',
          });
        }
      }
    } catch {}

    return NextResponse.json({
      success: true,
      provider: 'browser_tts_fallback',
      fallback: true,
      message: 'Voicebox local studio offline; using browser SpeechSynthesis fallback.',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Voiceover failed' }, { status: 500 });
  }
}
