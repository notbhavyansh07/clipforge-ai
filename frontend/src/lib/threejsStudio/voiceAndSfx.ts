export type VoicePersona = 'storyteller' | 'documentary' | 'clinical' | 'trailer';

const PERSONA_TUNING: Record<VoicePersona, { rate: number; pitch: number }> = {
  storyteller: { rate: 1.08, pitch: 1.02 },
  documentary: { rate: 0.98, pitch: 0.94 },
  clinical: { rate: 1.04, pitch: 0.96 },
  trailer: { rate: 0.92, pitch: 0.82 },
};

let sharedAudioCtx: AudioContext | null = null;
let sharedStreamDest: MediaStreamAudioDestinationNode | null = null;

function getAudioNodes(): { ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      sharedAudioCtx = new Ctx();
      sharedStreamDest = sharedAudioCtx.createMediaStreamDestination();
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  if (!sharedAudioCtx || !sharedStreamDest) return null;
  return { ctx: sharedAudioCtx, dest: sharedStreamDest };
}

export function getAudioCaptureStream(): MediaStream | null {
  const nodes = getAudioNodes();
  return nodes ? nodes.dest.stream : null;
}

export async function ensureAudioContextResumed(): Promise<void> {
  const nodes = getAudioNodes();
  if (nodes && nodes.ctx.state === 'suspended') {
    await nodes.ctx.resume().catch(() => {});
  }
}

export function startKeepAliveSilentBed(): () => void {
  const nodes = getAudioNodes();
  if (!nodes) return () => {};
  const osc = nodes.ctx.createOscillator();
  const gain = nodes.ctx.createGain();
  osc.frequency.value = 60;
  gain.gain.value = 0.0001;
  osc.connect(gain);
  gain.connect(nodes.dest);
  osc.start();
  return () => {
    try {
      osc.stop();
      osc.disconnect();
      gain.disconnect();
    } catch {}
  };
}

/**
 * Pre-fetches and decodes MP3 narration for a shot so WebM export bakes real voiceover audio.
 */
export async function fetchDecodedVoiceBuffer(text: string): Promise<AudioBuffer | null> {
  const nodes = getAudioNodes();
  if (!nodes || !text.trim()) return null;
  try {
    const res = await fetch('/api/v1/studio-3d/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return await nodes.ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

let activeVoiceSource: AudioBufferSourceNode | null = null;

export function playDecodedVoiceBuffer(buffer: AudioBuffer | null, shotDurationSec?: number): void {
  const nodes = getAudioNodes();
  if (!nodes || !buffer) return;
  if (activeVoiceSource) {
    try {
      activeVoiceSource.stop();
      activeVoiceSource.disconnect();
    } catch {}
    activeVoiceSource = null;
  }
  const src = nodes.ctx.createBufferSource();
  src.buffer = buffer;
  if (shotDurationSec && shotDurationSec > 0.4 && buffer.duration > shotDurationSec - 0.1) {
    src.playbackRate.value = Math.min(1.28, Math.max(1.0, buffer.duration / Math.max(0.4, shotDurationSec - 0.1)));
  }
  const gain = nodes.ctx.createGain();
  gain.gain.value = 1.45;
  src.connect(gain);
  gain.connect(nodes.ctx.destination);
  gain.connect(nodes.dest);
  activeVoiceSource = src;
  src.onended = () => {
    if (activeVoiceSource === src) activeVoiceSource = null;
  };
  src.start();
}

function connectAndPlay(node: AudioNode): void {
  const nodes = getAudioNodes();
  if (!nodes) return;
  node.connect(nodes.ctx.destination);
  node.connect(nodes.dest);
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
 * Speaks narration cleanly, pacing speech rate to fit inside the shot's exact duration.
 */
export async function speakNarrationLine(
  text: string,
  persona: VoicePersona,
  preferredVoiceName?: string,
  shotDurationSec = 2.8
): Promise<void> {
  if (!text.trim()) return;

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
  // Auto-fit rate so ~2.6 words/sec fits comfortably inside shotDurationSec
  const words = text.trim().split(/\s+/).length;
  const targetRate = words / Math.max(1.4, shotDurationSec - 0.25) / 2.5;
  utter.rate = Math.max(0.9, Math.min(1.38, tuning.rate * Math.max(1, targetRate)));
  utter.pitch = tuning.pitch;
  window.speechSynthesis.speak(utter);
}

/**
 * Synthesizes cinematic whoosh / impact / heartbeat / ding SFX and routes to speakers + export stream.
 */
export function playShotEffect(actLabel: string, styleId: string): void {
  const nodes = getAudioNodes();
  if (!nodes) return;
  const { ctx } = nodes;

  const now = ctx.currentTime;
  const upper = actLabel.toUpperCase();

  // Filtered cut whoosh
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
  connectAndPlay(whooshGain);
  noise.start(now);

  // Bass impact on TWIST / ALARM / HOOK
  if (upper.includes('TWIST') || upper.includes('ALARM') || upper.includes('HOOK')) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    connectAndPlay(g);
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
      connectAndPlay(hg);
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
    connectAndPlay(dg);
    ding.start(now + 0.04);
    ding.stop(now + 0.27);
  }
}
