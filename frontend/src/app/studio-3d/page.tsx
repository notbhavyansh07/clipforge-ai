'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { createStudioEngine, type StudioEngine, type StudioFrameState } from '@/lib/threejsStudio/sceneBuilder';
import {
  ANIMATION_STYLES,
  STORY_PRESETS,
  buildCustomStoryPreset,
  type AnimationStyleId,
  type StoryPreset,
  type StoryPresetId,
} from '@/lib/threejsStudio/storyboard';
import {
  fetchDecodedVoiceBuffer,
  getAudioCaptureStream,
  getRankedVoices,
  playDecodedVoiceBuffer,
  playShotEffect,
  speakNarrationLine,
  ensureAudioContextResumed,
  startKeepAliveSilentBed,
  type VoicePersona,
} from '@/lib/threejsStudio/voiceAndSfx';

const MASTER_PROMPT_SNIPPET = `Recreate this 2.5D style in Three.js code:
- Characters: High-DPI 512x1024 2D cel-shaded ink-outlined stickmen (#0F172A strokes, colored pill torsos, expressive eyes/eyebrows/mouths) on PlaneGeometry with alphaTest: 0.5 and castShadow: true.
- Environments: Painterly CanvasTexture 3D sets + EdgesGeometry ink trim + cutaway cross-sections + readable diegetic 3D screens + volumetric god-rays & dust particles.
- Lighting: Warm key DirectionalLight (#FFF4E0, 2048x2048 PCFSoftShadowMap), cool HemisphereLight, ACESFilmicToneMapping, SRGBColorSpace.
- Camera & Pacing: 9:16 PerspectiveCamera(42), cuts every 1.5-3s, FOV punch-ins, cutaway reveals, +/-3deg Dutch tilts, borderless centered bold white pop-in captions.`;

export default function Studio3DPage() {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StudioEngine | null>(null);
  const lastShotIdRef = useRef<string>('');

  const [activeStory, setActiveStory] = useState<StoryPreset>(STORY_PRESETS['prison-bank']);
  const [selectedStyle, setSelectedStyle] = useState<AnimationStyleId>('ricks-clips');
  const [topicInput, setTopicInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [voicePersona, setVoicePersona] = useState<VoicePersona>('storyteller');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [frameState, setFrameState] = useState<StudioFrameState>({
    timeSec: 0,
    durationSec: STORY_PRESETS['prison-bank'].durationSec,
    caption: STORY_PRESETS['prison-bank'].shots[0].caption,
    narration: STORY_PRESETS['prison-bank'].shots[0].narration,
    act: STORY_PRESETS['prison-bank'].shots[0].act,
    shotId: STORY_PRESETS['prison-bank'].shots[0].id,
    shotProgress: 0,
    shotDurationSec: STORY_PRESETS['prison-bank'].shots[0].endTime - STORY_PRESETS['prison-bank'].shots[0].startTime,
  });

  const timeRef = useRef(0);
  const isPlayingRef = useRef(true);
  isPlayingRef.current = isPlaying;
  const audioEnabledRef = useRef(false);
  audioEnabledRef.current = audioEnabled;
  const voicePersonaRef = useRef<VoicePersona>(voicePersona);
  voicePersonaRef.current = voicePersona;
  const voiceNameRef = useRef<string>(selectedVoiceName);
  voiceNameRef.current = selectedVoiceName;
  const activeStoryRef = useRef(activeStory);
  activeStoryRef.current = activeStory;

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const ranked = getRankedVoices();
      setVoices(ranked);
      if (ranked.length > 0 && !voiceNameRef.current) {
        setSelectedVoiceName(ranked[0].name);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;

    const engine = createStudioEngine(canvas, activeStoryRef.current);
    engineRef.current = engine;
    setFrameState(engine.renderAtTime(timeRef.current));

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlayingRef.current && engineRef.current) {
        const dur = activeStoryRef.current.durationSec;
        timeRef.current = (timeRef.current + dt) % dur;
        const nextState = engineRef.current.renderAtTime(timeRef.current);
        setFrameState(nextState);

        if (nextState.shotId !== lastShotIdRef.current) {
          lastShotIdRef.current = nextState.shotId;
          if (audioEnabledRef.current) {
            playShotEffect(nextState.act, activeStoryRef.current.style);
            speakNarrationLine(
              nextState.narration,
              voicePersonaRef.current,
              voiceNameRef.current,
              nextState.shotDurationSec
            );
          }
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const applyStory = (story: StoryPreset) => {
    timeRef.current = 0;
    lastShotIdRef.current = '';
    setActiveStory(story);
    setSelectedStyle(story.style);
    if (engineRef.current) {
      engineRef.current.setStory(story);
      setFrameState(engineRef.current.renderAtTime(0));
    }
    setIsPlaying(true);
  };

  const handleStylePick = (styleId: AnimationStyleId) => {
    setSelectedStyle(styleId);
    const matchingPreset = (Object.values(STORY_PRESETS) as StoryPreset[]).find(
      (p) => p.style === styleId
    );
    if (matchingPreset) {
      applyStory(matchingPreset);
    }
  };

  const handleGenerateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicInput.trim() || isGenerating) return;
    setIsGenerating(true);
    let hookTitle: string | undefined;

    try {
      const res = await fetch('/api/v1/ai/generate-hook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: topicInput.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        hookTitle = data?.hook || data?.title;
      }
    } catch {
      // Fall back cleanly to deterministic 5-act generator
    }

    const customStory = buildCustomStoryPreset(topicInput, selectedStyle, hookTitle);
    applyStory(customStory);
    setIsGenerating(false);
  };

  const handleScrub = (nextTime: number) => {
    timeRef.current = nextTime;
    if (engineRef.current) {
      setFrameState(engineRef.current.renderAtTime(nextTime));
    }
  };

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(MASTER_PROMPT_SNIPPET);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleExportWebM = async () => {
    const glCanvas = glCanvasRef.current;
    const engine = engineRef.current;
    if (!glCanvas || !engine || isExporting) return;

    setIsExporting(true);
    setIsPlaying(false);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 1080;
    exportCanvas.height = 1920;
    const ctx = exportCanvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    await ensureAudioContextResumed();
    const stopKeepAlive = startKeepAliveSilentBed();

    // Pre-fetch real TTS voiceover buffers for every shot so the exported video has full narration audio
    const voiceBuffers = new Map<string, AudioBuffer | null>();
    await Promise.all(
      activeStory.shots.map(async (s) => {
        const buf = await fetchDecodedVoiceBuffer(s.narration);
        voiceBuffers.set(s.id, buf);
      })
    );

    const stream = exportCanvas.captureStream(60);
    const audioStream = getAudioCaptureStream();
    if (audioStream) {
      for (const track of audioStream.getAudioTracks()) {
        stream.addTrack(track);
      }
    }
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 14_000_000,
      audioBitsPerSecond: 192_000,
    });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      stopKeepAlive();
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clipforge-3d-${activeStory.style}-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExporting(false);
    };

    recorder.start(250);

    const duration = activeStory.durationSec;
    const fps = 60;
    const totalFrames = Math.ceil(duration * fps);
    const exportStartMs = performance.now();

    let prevExportShot = '';
    for (let f = 0; f <= totalFrames; f++) {
      const t = (f / totalFrames) * duration;
      const state = engine.renderAtTime(t);
      timeRef.current = t;
      setFrameState(state);

      if (state.shotId !== prevExportShot) {
        prevExportShot = state.shotId;
        const shotMeta = activeStory.shots.find((s) => s.id === state.shotId);
        const shotDur = shotMeta ? shotMeta.endTime - shotMeta.startTime : undefined;
        playShotEffect(state.act, activeStory.style);
        playDecodedVoiceBuffer(voiceBuffers.get(state.shotId) || null, shotDur);
      }

      ctx.drawImage(glCanvas, 0, 0, 1080, 1920);

      // Subtle IMAX edge vignette in exported WebM
      const vig = ctx.createRadialGradient(540, 960, 460, 540, 960, 1180);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, 1080, 1920);

      // Pop-in Word-by-Word Gold Karaoke Caption (Instagram Reel style)
      const popScale = state.shotProgress < 0.12 ? 1.16 - (state.shotProgress / 0.12) * 0.16 : 1.0;
      const words = state.caption.split(/\s+/).filter(Boolean);
      const activeIdx = Math.min(words.length - 1, Math.floor(state.shotProgress * words.length));
      ctx.save();
      ctx.translate(540, 1480);
      ctx.scale(popScale, popScale);
      ctx.font = '900 66px Inter, system-ui, sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 14;
      const gap = 20;
      const widths = words.map((w) => ctx.measureText(w).width);
      const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, words.length - 1) * gap;
      let cursorX = -totalW / 2;
      ctx.textAlign = 'left';
      for (let wi = 0; wi < words.length; wi++) {
        ctx.strokeStyle = '#000000';
        ctx.strokeText(words[wi], cursorX, 0);
        ctx.fillStyle = wi === activeIdx ? '#FACC15' : '#FFFFFF';
        ctx.fillText(words[wi], cursorX, 0);
        cursorX += widths[wi] + gap;
      }
      ctx.restore();

      const waitMs = exportStartMs + t * 1000 - performance.now();
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }

    recorder.stop();
  };

  const popScaleCss =
    frameState.shotProgress < 0.12 ? 1.16 - (frameState.shotProgress / 0.12) * 0.16 : 1.0;

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Top Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-700 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              ClipForge
            </Link>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-400" />
              <h1 className="text-lg font-bold tracking-tight text-white">
                3D Shorts Studio (5 Channel Styles)
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedPrompt ? 'Copied 3D Prompt' : 'Copy 3D Master Prompt'}
            </button>

            <button
              onClick={handleExportWebM}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {isExporting ? 'Rendering 1080x1920...' : 'Export 9:16 WebM'}
            </button>
          </div>
        </div>

        {/* Main Studio Grid */}
        <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
          {/* 9:16 Phone Viewport */}
          <div className="mx-auto w-full max-w-[360px]">
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl border border-slate-800 bg-black shadow-2xl">
              <canvas
                ref={glCanvasRef}
                width={1080}
                height={1920}
                className="h-full w-full object-cover"
              />

              {/* Subtle IMAX / Interstellar-style edge vignette */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at center, transparent 58%, rgba(0,0,0,0.48) 100%)',
                }}
              />

              {/* Word-by-word gold karaoke pop-in caption (Instagram Reel style) */}
              <div
                className="pointer-events-none absolute inset-x-3 bottom-[16%] text-center transition-transform duration-75"
                style={{ transform: `scale(${popScaleCss})` }}
              >
                <span
                  className="inline-flex flex-wrap justify-center gap-x-1.5 max-w-full px-2 text-lg sm:text-xl leading-tight font-black uppercase tracking-tight"
                  style={{
                    WebkitTextStroke: '2px #000000',
                    textShadow: '0 4px 14px rgba(0,0,0,0.9)',
                  }}
                >
                  {frameState.caption.split(/\s+/).filter(Boolean).map((word, idx, arr) => {
                    const activeIdx = Math.min(arr.length - 1, Math.floor(frameState.shotProgress * arr.length));
                    return (
                      <span key={idx} className={idx === activeIdx ? 'text-amber-400' : 'text-white'}>
                        {word}
                      </span>
                    );
                  })}
                </span>
              </div>

              {/* Subtle Top Act Pill */}
              <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold tracking-wider text-amber-300 backdrop-blur-sm">
                {frameState.act}
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-slate-400">{frameState.narration}</p>
          </div>

          {/* Controls, Styles, AI Topic Generator & Timeline */}
          <div className="flex flex-col gap-5">
            {/* AI Topic -> 5-Act 3D Short Generator */}
            <form
              onSubmit={handleGenerateCustom}
              className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4"
            >
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Create Custom 3D Short From Any Idea
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  placeholder="e.g. Why Submarines Implode, How GPS Works..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={isGenerating || !topicInput.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
                >
                  <Wand2 className="h-4 w-4" />
                  {isGenerating ? 'Scripting...' : 'Generate 5-Act Short'}
                </button>
              </div>
            </form>

            {/* 5 Channel Style Engines */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Channel 3D Style Engine
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {ANIMATION_STYLES.map((st) => {
                  const active = selectedStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      onClick={() => handleStylePick(st.id)}
                      className={`rounded-lg border p-3 text-left transition ${
                        active
                          ? 'border-amber-500/80 bg-amber-500/10 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: st.badgeColor }}
                        />
                        <span className="text-xs font-bold">{st.label}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">{st.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Preset Stories */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Ready-to-Render Reference Presets
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(STORY_PRESETS) as StoryPresetId[]).map((id) => {
                  const p = STORY_PRESETS[id];
                  const active = activeStory.id === id;
                  return (
                    <button
                      key={id}
                      onClick={() => applyStory(p)}
                      className={`rounded-lg border px-3 py-2 text-left transition ${
                        active
                          ? 'border-amber-500/80 bg-amber-500/10 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">{p.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{p.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Playback, Neural Human Voice, SFX & Scrubber */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setIsPlaying((v) => !v)}
                    disabled={isExporting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {isPlaying ? 'Pause' : 'Play'}
                  </button>
                  <button
                    onClick={() => handleScrub(0)}
                    disabled={isExporting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Restart
                  </button>
                  <button
                    onClick={() => {
                      const next = !audioEnabled;
                      setAudioEnabled(next);
                      if (!next && 'speechSynthesis' in window) window.speechSynthesis.cancel();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${
                      audioEnabled
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    {audioEnabled ? 'Human Voice + SFX On' : 'Voice + SFX Off'}
                  </button>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {frameState.timeSec.toFixed(1)}s / {activeStory.durationSec.toFixed(1)}s
                </span>
              </div>

              <div className="mb-3 grid gap-2 sm:grid-cols-2">
                <select
                  value={voicePersona}
                  onChange={(e) => setVoicePersona(e.target.value as VoicePersona)}
                  className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="storyteller">Persona: Rick&apos;s Clips Storyteller</option>
                  <option value="documentary">Persona: Kurzgesagt / Primal Warm</option>
                  <option value="clinical">Persona: Zack D. Films Crisp</option>
                  <option value="trailer">Persona: Deep Trailer Narrator</option>
                </select>
                <select
                  value={selectedVoiceName}
                  onChange={(e) => setSelectedVoiceName(e.target.value)}
                  className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  {voices.length === 0 ? (
                    <option value="">Default System Neural Voice</option>
                  ) : (
                    voices.slice(0, 12).map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <input
                type="range"
                min={0}
                max={activeStory.durationSec}
                step={0.05}
                value={frameState.timeSec}
                disabled={isExporting}
                onChange={(e) => {
                  setIsPlaying(false);
                  handleScrub(parseFloat(e.target.value));
                }}
                className="w-full accent-amber-500"
              />
            </div>

            {/* Shot Timeline */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Shot Timeline
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {activeStory.shots.map((shot) => {
                  const isCurrent =
                    frameState.timeSec >= shot.startTime && frameState.timeSec < shot.endTime;
                  return (
                    <button
                      key={shot.id}
                      onClick={() => {
                        setIsPlaying(false);
                        handleScrub(shot.startTime + 0.05);
                      }}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                        isCurrent
                          ? 'border-amber-500 bg-amber-500/15 text-white'
                          : 'border-slate-800/80 bg-slate-950/50 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-amber-400">{shot.act}</div>
                        <div className="mt-0.5 text-slate-200">{shot.caption}</div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {shot.startTime.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
