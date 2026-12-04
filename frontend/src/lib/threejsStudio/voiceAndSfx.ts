export type VoicePersona = 'storyteller' | 'documentary' | 'clinical' | 'trailer';

const PERSONA_TUNING: Record<VoicePersona, { rate: number; pitch: number }> = {
  storyteller: { rate: 1.08, pitch: 1.02 },
  documentary: { rate: 0.98, pitch: 0.94 },
  clinical: { rate: 1.04, pitch: 0.96 },
  trailer: { rate: 0.92, pitch: 0.82 },
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Ranks installed SpeechSynthesis voices so natural/neural voices are picked first.
 */
export function getRankedVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  const score = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let s = v.lang.startsWith('en') ? 50 : 0;
    if (name.includes('natural')) s += 40;
    if (name.includes('online')) s += 30;
    if (name.includes('google us english') || name.includes('google uk english')) s += 28;
    if (name.includes('andrew') || name.includes('guy') || name.includes('brian') || name.includes('aria')) s += 20;
    if (name.includes('daniel') || name.includes('samantha') || name.includes('alex')) s += 15;
    if (v.localService === false) s += 10;
    return s;
  };
  return [...voices].sort((a, b) => score(b) - score(a));
}

/**
 * Speaks narration cleanly: tries ClipForge's /api/v1/ai/voiceover (Voicebox) first,
 * then falls back to the highest-ranked neural browser voice.
 */
export async function speakNarrationLine(
  text: string,
  persona: VoicePersona,
  preferredVoiceName?: string
): Promise<void> {
  if (!text.trim()) return;

  // Try Voicebox / backend human TTS first if running
  try {
    const res = await fetch('/api/v1/ai/voiceover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        style: persona === 'trailer' ? 'trailer' : 'hype',
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.audio_base64) {
        const audio = new Audio(`data:${data.mime_type || 'audio/wav'};base64,${data.audio_base64}`);
        await audio.play();
        return;
      }
    }
  } catch {
    // Fall through to neural SpeechSynthesis
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();

  const utter = new SpeechSynthesisUtterance(text);
  const ranked = getRankedVoices();
  const chosen =
    (preferredVoiceName && ranked.find((v) => v.name === preferredVoiceName)) || ranked[0];
  if (chosen) utter.voice = chosen;

  const tuning = PERSONA_TUNING[persona];
  utter.rate = tuning.rate;
  utter.pitch = tuning.pitch;
  window.speechSynthesis.speak(utter);
}

/**
 * Synthesizes cinematic whoosh / impact / heartbeat / ding SFX via Web Audio API.
 */
export function playShotEffect(actLabel: string, styleId: string): void {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const upper = actLabel.toUpperCase();

  // Soft filtered whoosh on every cut
  const bufferSize = Math.floor(ctx.sampleRate * 0.16);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(320, now);
  filter.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
  filter.Q.value = 1.8;

  const whooshGain = ctx.createGain();
  whooshGain.gain.setValueAtTime(0.08, now);
  whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  noise.connect(filter);
  filter.connect(whooshGain);
  whooshGain.connect(ctx.destination);
  noise.start(now);

  // Bass impact on TWIST / CUTAWAY / ALARM / HOOK
  if (upper.includes('TWIST') || upper.includes('ALARM') || upper.includes('HOOK')) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Heartbeat lub-dub for Zack D. Films 3D
  if (styleId === 'zack-d-films') {
    for (const offset of [0.05, 0.22]) {
      const hb = ctx.createOscillator();
      const hg = ctx.createGain();
      hb.type = 'sine';
      hb.frequency.setValueAtTime(85, now + offset);
      hb.frequency.exponentialRampToValueAtTime(38, now + offset + 0.11);
      hg.gain.setValueAtTime(0.18, now + offset);
      hg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      hb.connect(hg);
      hg.connect(ctx.destination);
      hb.start(now + offset);
      hb.stop(now + offset + 0.13);
    }
  }

  // Bright chime on PAYOFF / VAULT
  if (upper.includes('PAYOFF') || upper.includes('VAULT')) {
    const ding = ctx.createOscillator();
    const dg = ctx.createGain();
    ding.type = 'triangle';
    ding.frequency.setValueAtTime(880, now + 0.04);
    ding.frequency.exponentialRampToValueAtTime(1320, now + 0.18);
    dg.gain.setValueAtTime(0.08, now + 0.04);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    ding.connect(dg);
    dg.connect(ctx.destination);
    ding.start(now + 0.04);
    ding.stop(now + 0.27);
  }
}
