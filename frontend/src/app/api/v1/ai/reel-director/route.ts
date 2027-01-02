import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface SceneBeat {
  time_range: string;
  visual_action: string;
  sfx_cue: string;
  zoom_scale: number;
}

interface ReelDirectorPlan {
  title: string;
  hook_text: string;
  caption_preset: 'karaoke_bold' | 'neon_cyber' | 'minimal_clean';
  color_preset: 'viral_vibrant' | 'cyber_neon' | 'cinema_hdr';
  framing_mode: 'split_facecam' | 'fill_player_track';
  playback_rate: number;
  enable_punch_in_zoom: boolean;
  pattern_interrupt_sec: number;
  target_lufs: number;
  broll_keywords: string[];
  scene_beats: SceneBeat[];
  agent_personas: string[];
  agent_pipeline: string;
}

/** Anti-AI-slop filter inspired by blader/humanizer + coreyhaines31/marketingskills. */
function humanizeCopy(text: string): string {
  return text
    .replace(/\b(unleash|unlock|delve|tapestry|game-changer|mind-blowing|elevate|seamlessly|revolutionize)\b/gi, '')
    .replace(/—+/g, ' - ')
    .replace(/!{2,}/g, '!')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildRuleBasedPlan(prompt: string, currentTitle: string, currentHook: string): ReelDirectorPlan {
  const p = prompt.toLowerCase();
  const caption_preset =
    p.includes('neon') || p.includes('cyber') || p.includes('phonk')
      ? 'neon_cyber'
      : p.includes('clean') || p.includes('minimal') || p.includes('story')
      ? 'minimal_clean'
      : 'karaoke_bold';
  const color_preset =
    p.includes('neon') || p.includes('cyber')
      ? 'cyber_neon'
      : p.includes('cinema') || p.includes('dark')
      ? 'cinema_hdr'
      : 'viral_vibrant';
  const playback_rate =
    p.includes('fast') || p.includes('hype') || p.includes('phonk')
      ? 1.2
      : p.includes('slow')
      ? 0.9
      : 1.05;
  const split = !p.includes('full') && !p.includes('single');

  const cleanBase = humanizeCopy(currentTitle.replace(/#Shorts/gi, ''));
  const rawHook =
    p.includes('question') || p.includes('curious')
      ? `WAIT UNTIL YOU SEE HOW THIS ENDS 🤯`
      : p.includes('shock') || p.includes('insane')
      ? `NO WAY THIS ACTUALLY HAPPENED 😱🔥`
      : currentHook || `WATCH THE FIRST 3 SECONDS ⚡🔥`;

  return {
    title: cleanBase ? `${cleanBase} #Shorts`.slice(0, 95) : 'Viral Pro Reel Cut #Shorts',
    hook_text: humanizeCopy(rawHook).slice(0, 60),
    caption_preset,
    color_preset,
    framing_mode: split ? 'split_facecam' : 'fill_player_track',
    playback_rate,
    enable_punch_in_zoom: !p.includes('static'),
    pattern_interrupt_sec: playback_rate >= 1.15 ? 1.8 : 2.5,
    target_lufs: -14,
    broll_keywords: prompt
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 4),
    scene_beats: [
      { time_range: '0.0s–2.5s', visual_action: '0-2s Hook Overlay + Punch-In Zoom 1.12x', sfx_cue: 'sub-drop + whoosh', zoom_scale: 1.12 },
      { time_range: '2.5s–9.0s', visual_action: split ? 'Split Facecam + Fast-Cut Action' : 'Dynamic Player Track', sfx_cue: 'riser-subtle', zoom_scale: 1.04 },
      { time_range: '9.0s–16.0s', visual_action: 'Peak Climax + Karaoke Bold Captions', sfx_cue: 'impact-hit', zoom_scale: 1.15 },
      { time_range: '16.0s–21.0s', visual_action: 'Seamless Loop Payoff + Micro Audio Fade', sfx_cue: 'reverse-whoosh', zoom_scale: 1.0 },
    ],
    agent_personas: [
      'Agency-Agents Short-Form Hook Strategist',
      'OpenMontage Beat-by-Beat Pacing Editor',
      'Humanizer Anti-Slop Copy Reviewer',
    ],
    agent_pipeline: 'openmontage-agency-director',
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const prompt = String(body?.prompt || '').trim();
    const currentTitle = String(body?.title || 'Viral Stream Highlight').trim();
    const currentHook = String(body?.hook_text || '').trim();

    if (!prompt) {
      return NextResponse.json({ success: false, error: 'Prompt is required' }, { status: 400 });
    }

    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (geminiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `You are a viral YouTube Shorts / Instagram Reels AI Director (like OpusClip + Submagic).
Given the user prompt: "${prompt}"
Current video title: "${currentTitle}"
Return ONLY valid JSON with these exact keys:
{
  "title": "short catchy title under 70 chars with #Shorts",
  "hook_text": "punchy 0-3s on-screen hook under 55 chars with 1-2 emojis",
  "caption_preset": "karaoke_bold" | "neon_cyber" | "minimal_clean",
  "color_preset": "viral_vibrant" | "cyber_neon" | "cinema_hdr",
  "framing_mode": "split_facecam" | "fill_player_track",
  "playback_rate": 1.0 | 1.05 | 1.15 | 1.2,
  "enable_punch_in_zoom": true | false,
  "broll_keywords": ["kw1", "kw2", "kw3"]
}`,
                    },
                  ],
                },
              ],
            }),
            signal: AbortSignal.timeout(7000),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return NextResponse.json({
              success: true,
              plan: { ...parsed, agent_pipeline: 'gemini-2.0-flash-reel-director' },
            });
          }
        }
      } catch {}
    }

    const plan = buildRuleBasedPlan(prompt, currentTitle, currentHook);
    return NextResponse.json({ success: true, plan });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Reel director failed' },
      { status: 500 }
    );
  }
}
