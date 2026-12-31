'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Sparkles,
  Clock,
  Youtube,
  Share2,
  Calendar,
  Flame,
  Loader2,
  Play,
  TrendingUp,
  Radio,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  Cpu,
  Activity,
  Layers,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { AutopilotStatus, AutopilotSlot } from '@/lib/types';
import AIModelHarnessModal from '@/components/AIModelHarnessModal';
import TrendingClipDigest from '@/components/TrendingClipDigest';
import InstagramManualPrepButton from '@/components/InstagramManualPrepButton';

export default function AutoPilotPage() {
  const [status, setStatus] = useState<AutopilotStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [squadData, setSquadData] = useState<any | null>(null);
  const [heartbeating, setHeartbeating] = useState(false);
  const [isAIHarnessOpen, setIsAIHarnessOpen] = useState(false);
  const [activeAIModel, setActiveAIModel] = useState<string>('gemini-free');
  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');
  const [previewClip, setPreviewClip] = useState<any | null>(null);
  const [scheduleDay, setScheduleDay] = useState<'today' | 'tomorrow'>('today');
  const [oauthBanner, setOauthBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [authorizingYT, setAuthorizingYT] = useState(false);
  const [agentLoop, setAgentLoop] = useState<any | null>(null);
  const [runningAutonomous, setRunningAutonomous] = useState(false);
  const [cleaningDupes, setCleaningDupes] = useState(false);
  const [autonomousBanner, setAutonomousBanner] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const oauth = params.get('oauth');
      if (oauth === 'success') {
        const ch = params.get('channel') || '@salviashu02';
        localStorage.setItem('clipforge_yt_channel', ch);
        setOauthBanner({ type: 'success', text: `YouTube OAuth Authorized! Real Shorts uploads are now active for ${ch}.` });
        window.history.replaceState({}, '', '/autopilot');
      } else if (oauth === 'error') {
        setOauthBanner({ type: 'error', text: `Google OAuth error: ${params.get('reason') || 'Authorization canceled'}` });
        window.history.replaceState({}, '', '/autopilot');
      }
    }
  }, []);

  const handleConnectYouTubeOAuth = async () => {
    try {
      setAuthorizingYT(true);
      const res = await fetch('/api/v1/youtube/oauth/url');
      const data = await res.json();
      if (data.authorization_url) {
        window.location.href = data.authorization_url;
      } else if (data.fallback_direct) {
        await api.connectYouTubeDirect('@salviashu02');
        setOauthBanner({
          type: 'success',
          text: data.message || 'Direct Channel Sync connected for @salviashu02.',
        });
        await loadStatus(true);
      } else {
        setOauthBanner({
          type: 'error',
          text: data.message || 'OAuth URL could not be generated.',
        });
      }
    } catch (e: any) {
      setOauthBanner({ type: 'error', text: `OAuth init failed: ${e.message}` });
    } finally {
      setAuthorizingYT(false);
    }
  };

  useEffect(() => {
    setActiveAIModel(api.getActiveAIProvider());
    const onProviderChange = (e: any) => {
      if (e.detail?.providerId) setActiveAIModel(e.detail.providerId);
    };
    window.addEventListener('clipforge_ai_provider_changed', onProviderChange);
    return () => window.removeEventListener('clipforge_ai_provider_changed', onProviderChange);
  }, []);

  // Live IST Clock & 10-second autonomous daemon poll
  const [istTime24, setIstTime24] = useState<string>('');

  const getCountdownToSlot = (targetTime24: string, isTomorrow: boolean) => {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utc + 3600000 * 5.5);
    const [hh, mm, ss] = targetTime24.split(':').map(Number);
    const target = new Date(ist);
    if (isTomorrow) target.setDate(target.getDate() + 1);
    target.setHours(hh, mm, ss || 0, 0);
    const diffSec = Math.floor((target.getTime() - ist.getTime()) / 1000);
    if (diffSec <= 0) return 'Due now (Auto-uploading...)';
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    return `In ${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
      const ist = new Date(utc + (3600000 * 5.5));
      setCurrentTimeStr(ist.toLocaleTimeString('en-US', { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      const pad = (n: number) => String(n).padStart(2, '0');
      setIstTime24(`${pad(ist.getHours())}:${pad(ist.getMinutes())}:${pad(ist.getSeconds())}`);
    };
    updateTime();
    const timeInterval = setInterval(updateTime, 1000);
    const syncInterval = setInterval(() => loadStatus(true), 10000);
    return () => {
      clearInterval(timeInterval);
      clearInterval(syncInterval);
    };
  }, []);

  const loadStatus = async (silent: boolean = false) => {
    try {
      if (!silent) setLoading(true);
      const [data, squad, loopData] = await Promise.all([
        api.getAutopilotStatus(true),
        api.getPaperclipSquad(),
        fetch('/api/v1/pipeline/content-agent').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      setStatus(data);
      setSquadData(squad);
      if (loopData?.pipeline) setAgentLoop(loopData);
    } catch (e) {
      console.error('Failed to load autopilot status:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleTriggerHeartbeat = async () => {
    try {
      setHeartbeating(true);
      await api.triggerSquadHeartbeat();
      const updatedSquad = await api.getPaperclipSquad();
      setSquadData(updatedSquad);
    } catch (e) {
      console.error(e);
    } finally {
      setHeartbeating(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleUploadSingleSlot = async (slotNumber: number) => {
    try {
      setUploadingSlot(slotNumber);
      await api.triggerSlotUpload(slotNumber, scheduleDay === 'tomorrow');
      await loadStatus();
    } catch (e: any) {
      alert(`Upload error: ${e.message}`);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleRunAutonomousPipeline = async () => {
    try {
      setRunningAutonomous(true);
      const res = await fetch('/api/v1/autopilot/autonomous', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region: 'IN' }),
      });
      const data = await res.json();
      if (Array.isArray(data?.clips) && data.clips.length > 0 && typeof window !== 'undefined') {
        try {
          const existingRaw = localStorage.getItem('clipforge_clips_v1');
          const existing = existingRaw ? JSON.parse(existingRaw) : [];
          const merged = [
            ...data.clips,
            ...(Array.isArray(existing) ? existing.filter((e: any) => !data.clips.some((n: any) => n.id === e.id)) : []),
          ];
          localStorage.setItem('clipforge_clips_v1', JSON.stringify(merged));
        } catch {}
      }
      if (data?.selected_trend) {
        setAutonomousBanner(
          `Agent-Reach ingested "${data.selected_trend.title}" (${data.selected_trend.source_platform}) → ${data.generated_clips_count} fresh viral Shorts moved into your schedule queue.`
        );
      } else {
        setAutonomousBanner(data?.message || 'Autonomous pipeline checked all trending sources.');
      }
      await loadStatus(true);
    } catch (e: any) {
      setAutonomousBanner(`Autonomous pipeline error: ${e.message}`);
    } finally {
      setRunningAutonomous(false);
    }
  };

  const handleCleanLowViewDuplicates = async () => {
    try {
      setCleaningDupes(true);
      const auditRes = await fetch('/api/v1/youtube/cleanup-duplicates');
      const audit = await auditRes.json();
      const dupeCount = Array.isArray(audit?.duplicate_ids) ? audit.duplicate_ids.length : 0;
      if (dupeCount === 0) {
        setAutonomousBanner(`Channel @salviashu02 audited (${audit?.count || 0} videos): 0 low-view duplicates found.`);
        return;
      }
      const delRes = await fetch('/api/v1/youtube/cleanup-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, video_ids: audit.duplicate_ids }),
      });
      const delData = await delRes.json();
      setAutonomousBanner(
        `Cleaned ${delData?.deleted_count || 0} low/zero-view duplicate(s) on @salviashu02 while keeping all higher-reach copies.`
      );
      await loadStatus(true);
    } catch (e: any) {
      setAutonomousBanner(`Duplicate cleanup error: ${e.message}`);
    } finally {
      setCleaningDupes(false);
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* 1. Header Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-800/80">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2.5 rounded-xl bg-[#141624] hover:bg-[#1c1f32] text-gray-400 hover:text-white transition border border-gray-800 shadow-sm"
            title="Return to Projects Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black text-white tracking-tight flex items-center gap-2 flex-wrap">
                <span>Scheduled Auto-Pilot</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800 flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  3 SHORTS / DAY
                </span>
              </h1>
            </div>
          </div>
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {!status?.oauth_ready ? (
            <button
              onClick={handleConnectYouTubeOAuth}
              disabled={authorizingYT}
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-red-600/90 hover:bg-red-500 text-white transition flex items-center gap-2 shadow-lg shadow-red-600/25"
              title="Authorize Google OAuth to upload real MP4 Shorts to your YouTube channel"
            >
              {authorizingYT ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Youtube className="w-4 h-4 fill-current" />}
              <span>Authorize Real YouTube Upload</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="px-3 py-2 rounded-xl text-xs font-mono font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-700 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>YouTube API v3 Authorized</span>
              </span>
            </div>
          )}

          <button
            onClick={handleRunAutonomousPipeline}
            disabled={runningAutonomous}
            className="px-3.5 py-2.5 rounded-xl text-xs font-mono font-bold bg-gradient-to-r from-cyan-600/90 to-purple-600/90 hover:from-cyan-500 hover:to-purple-500 text-white border border-cyan-400/40 transition flex items-center gap-2 shadow-lg shadow-cyan-950/30"
            title="Auto-discover trending videos via Agent-Reach, ingest, slice viral clips, and queue"
          >
            {runningAutonomous ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
            <span>{runningAutonomous ? 'Auto-Ingesting...' : 'Agent-Reach Auto-Clip'}</span>
          </button>

          <button
            onClick={handleCleanLowViewDuplicates}
            disabled={cleaningDupes}
            className="px-3.5 py-2.5 rounded-xl text-xs font-mono font-bold bg-[#151726] hover:bg-[#1e2136] text-amber-300 border border-amber-500/40 hover:border-amber-400 transition flex items-center gap-2 shadow-sm"
            title="Audit @salviashu02 and remove 0/low-view duplicates while keeping high-reach videos"
          >
            {cleaningDupes ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />}
            <span>{cleaningDupes ? 'Cleaning Dupes...' : 'Clean 0-View Dupes'}</span>
          </button>

          <button
            onClick={() => setIsAIHarnessOpen(true)}
            className="px-3.5 py-2.5 rounded-xl text-xs font-mono font-bold bg-[#151726] hover:bg-[#1e2136] text-purple-300 border border-purple-500/40 hover:border-purple-400 transition flex items-center gap-2 shadow-sm"
            title="Switch Free AI Model Gateway (Gemini, DeepSeek, Ollama, Claude)"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span>AI: {activeAIModel === 'openrouter-free' ? 'DeepSeek R1' : activeAIModel === 'ollama-local' ? 'Local Ollama' : activeAIModel === 'claude-code-proxy' ? 'Claude Proxy' : 'Gemini 2.5 Flash'}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </button>

          <button
            onClick={() => loadStatus(false)}
            disabled={loading}
            className="p-2.5 rounded-xl bg-[#151724] hover:bg-[#1e2133] border border-gray-800 text-gray-300 hover:text-white transition"
            title="Refresh Schedule Status"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {autonomousBanner && (
        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/30 px-4 py-3 text-xs font-mono text-cyan-200 flex items-center justify-between gap-3">
          <span>{autonomousBanner}</span>
          <button onClick={() => setAutonomousBanner(null)} className="text-cyan-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {oauthBanner && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-semibold ${
            oauthBanner.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/70 border-red-500/40 text-red-300'
          }`}
        >
          <span>{oauthBanner.text}</span>
          <button
            type="button"
            onClick={() => setOauthBanner(null)}
            className="p-1 rounded-lg hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Daily 3-Slot Peak Viral Schedule Radar */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-purple-400" />
              <span>Daily 3-Slot YouTube Peak Viral Schedule</span>
            </h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono text-emerald-400 bg-emerald-950/80 px-3 py-1 rounded-xl border border-emerald-800 flex items-center gap-1.5 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>IST: {currentTimeStr || '11:28:00 AM'}</span>
            </span>
            <span className="text-xs font-mono text-purple-300 bg-purple-950/80 px-3 py-1 rounded-xl border border-purple-800">
              {status?.channel_title || '@salviashu02'}
            </span>
          </div>
        </div>

        {/* Day Selector Tabs */}
        <div className="flex items-center gap-2 border-b border-gray-800/80 pb-3 flex-wrap">
          <button
            type="button"
            onClick={() => setScheduleDay('today')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              scheduleDay === 'today'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                : 'bg-[#151726] text-gray-400 hover:text-white border border-gray-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Today&apos;s Peak Schedule ({status?.today_label || 'Today'})</span>
            <span className="text-[10px] bg-purple-900/80 text-purple-200 px-2 py-0.5 rounded-full font-mono">
              3 Slots
            </span>
          </button>

          <button
            type="button"
            onClick={() => setScheduleDay('tomorrow')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              scheduleDay === 'tomorrow'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-[#151726] text-gray-400 hover:text-white border border-gray-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Tomorrow&apos;s Viral Queue ({status?.tomorrow_label || 'Tomorrow'})</span>
            <span className="text-[10px] bg-emerald-950 text-emerald-400 px-2 py-0.5 rounded-full font-mono border border-emerald-800">
              3 NEW CLIPS LOCKED
            </span>
          </button>
        </div>

        {/* Live Timing Window Banner */}
        <div className="p-3.5 rounded-2xl bg-[#141727] border border-purple-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="text-gray-300">
              {scheduleDay === 'today' ? (
                status?.next_slot && status.next_slot.status !== 'published' ? (
                  <>Next algorithmic upload: <strong className="text-white">Slot #{status.next_slot.slot_number} ({status.next_slot.creator_name} - {status.next_slot.target_time_ist} IST)</strong> <span className="text-amber-300 font-mono ml-1">({getCountdownToSlot(status.next_slot.target_time_ist, false)})</span></>
                ) : (
                  <>All 3 peak viral slots for <strong className="text-emerald-300">{status?.today_label || 'Today'}</strong> are <strong className="text-emerald-300">PUBLISHED LIVE</strong>!</>
                )
              ) : (
                <>Tomorrow&apos;s Viral Lineup ({status?.tomorrow_label || 'Tomorrow'}): <strong className="text-emerald-300">3 Fresh Viral Clips with 99+ Retention Ready for 1:30 PM, 6:00 PM, and 9:30 PM IST</strong></>
              )}
            </span>
          </div>
          <span className="text-[11px] font-mono text-purple-300 font-bold bg-purple-900/50 px-2.5 py-1 rounded-lg border border-purple-700 shrink-0">
            {scheduleDay === 'today' ? 'Backend Cron: 13:30, 18:00, 21:30 IST' : 'Persistent backend queue'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(scheduleDay === 'tomorrow' ? (status?.tomorrow_slots || []) : (status?.slots || [])).map((slot: AutopilotSlot) => {
            const isPublished = slot.status === 'published';
            const isTargetLoading = uploadingSlot === slot.slot_number;

            return (
              <div
                key={slot.slot_number}
                className={`rounded-3xl p-5 border transition-all duration-300 relative flex flex-col justify-between space-y-4 ${
                  isPublished
                    ? 'bg-[#0f141f] border-emerald-500/40 shadow-lg shadow-emerald-950/20'
                    : 'bg-[#12141e] border-purple-900/40 hover:border-purple-500/50 shadow-xl'
                }`}
              >
                {/* Slot Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-purple-950 text-purple-300 border border-purple-800">
                      SLOT #{slot.slot_number}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold font-mono border flex items-center gap-1.5 ${
                        isPublished
                          ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                          : 'bg-yellow-950 text-yellow-300 border-yellow-800'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isPublished ? 'bg-emerald-400' : 'bg-yellow-400 animate-pulse'}`} />
                      <span>{isPublished ? 'PUBLISHED LIVE' : 'SCHEDULED FOR PEAK'}</span>
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-black text-white">{slot.target_time_label}</h3>
                    <div className="flex items-center justify-between text-xs mt-1 gap-2 flex-wrap">
                      <span className="text-purple-300 font-semibold">Target Creator: {slot.creator_name}</span>
                      <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800">
                        {isPublished ? '● Live on Shorts' : getCountdownToSlot(slot.target_time_ist, scheduleDay === 'tomorrow')}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    {slot.peak_strategy}
                  </p>
                </div>

                {/* Assigned Clip Preview Box */}
                {slot.clip ? (
                  <div className="p-3 rounded-2xl bg-[#161826] border border-gray-800/80 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-24 rounded-xl overflow-hidden bg-black shrink-0 border border-gray-700 relative">
                        <img
                          src={slot.clip.thumbnail_path || '/clips/clip-speed-01-crash_thumb.jpg'}
                          alt={slot.clip.title}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 text-[8px] font-mono bg-black/80 text-white px-1 rounded">
                          {slot.clip.duration}s
                        </span>
                      </div>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[10px] font-mono text-gray-400 flex items-center gap-1">
                          <Flame className="w-3 h-3 text-red-400" />
                          <span>Virality: {slot.clip.virality_score}/100</span>
                        </div>
                        <h4 className="text-xs font-bold text-white line-clamp-2 leading-tight">
                          {slot.clip.title}
                        </h4>
                        <div className="text-[10px] text-gray-400 line-clamp-1">
                          📍 {slot.clip.location || 'Los Santos'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-between text-[11px] text-gray-400 border-t border-gray-800/60">
                      <span>YouTube Shorts:</span>
                      <span className="font-mono text-emerald-400 font-bold">1080×1920 60FPS</span>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-gray-500 border border-dashed border-gray-800 rounded-2xl">
                    No clip queued for this slot yet.
                  </div>
                )}

                {/* Slot Action Footer */}
                <div className="pt-2 flex flex-col gap-2">
                  {slot.clip && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewClip(slot.clip)}
                        className="w-full py-2 px-3 rounded-xl bg-[#161928] hover:bg-[#20253d] text-purple-300 hover:text-white text-xs font-semibold border border-purple-900/40 transition flex items-center justify-center gap-2 shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5 fill-current text-purple-400" />
                        <span>Preview</span>
                      </button>
                      <Link
                        href={`/editor/${slot.clip.video_id || 'vid-demo-01'}`}
                        className="w-full py-2 px-3 rounded-xl bg-[#161928] hover:bg-[#20253d] text-cyan-300 hover:text-white text-xs font-semibold border border-cyan-900/40 transition flex items-center justify-center gap-2 shadow-sm"
                      >
                        <span>Manual Edit</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  )}

                  {slot.clip && (
                    <InstagramManualPrepButton
                      clip={slot.clip}
                      className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-pink-600/80 to-purple-600/80 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
                    />
                  )}

                  {isPublished && slot.youtube_url ? (
                    <a
                      href={slot.youtube_url}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:opacity-95 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40"
                    >
                      <Youtube className="w-4 h-4 text-red-300 fill-current" />
                      <span>Watch Live on Your YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5 ml-1" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!status?.oauth_ready) {
                          setOauthBanner({
                            type: 'error',
                            text: 'YouTube OAuth is not authorized yet. Click "Authorize Real YouTube Upload" above to connect @salviashu02 and post for real.',
                          });
                          return;
                        }
                        handleUploadSingleSlot(slot.slot_number);
                      }}
                      disabled={isTargetLoading}
                      className="w-full py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-md shadow-purple-600/20"
                    >
                      {isTargetLoading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading to @salviashu02...</span>
                        </>
                      ) : (
                        <>
                          <Youtube className="w-3.5 h-3.5 text-red-400" />
                          <span>{status?.oauth_ready ? `Upload Slot #${slot.slot_number} to YouTube` : `Authorize YouTube to Upload #${slot.slot_number}`}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {Array.isArray(status?.digest) && status.digest.length > 0 && (
        <section className="space-y-3 rounded-3xl border border-cyan-500/20 bg-[#10131d] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white"><TrendingUp className="h-4 w-4 text-cyan-400" />Trending Clip Digest</h2>
              <p className="mt-1 text-xs text-gray-400">Fresh backend-rendered Shorts. Preview before using a scheduled slot.</p>
            </div>
            <span className="rounded-lg border border-cyan-900 px-2 py-1 text-[10px] font-mono text-cyan-300">{status.digest.length} clips</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {status.digest.slice(0, 8).map((item: any) => (
              <div key={item.clip_id || item.id} className="rounded-2xl border border-gray-800 bg-black/20 p-3">
                <div className="flex gap-3">
                  <img src={item.thumbnail || '/clips/clip-speed-01-crash_thumb.jpg'} alt="" className="h-20 w-14 rounded-lg border border-gray-800 object-cover" />
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-xs font-bold text-white">{item.title}</h3>
                    <p className="mt-1 truncate text-[10px] text-gray-400">{item.source_creator || 'Creator'}</p>
                    <p className="mt-1 text-[10px] text-cyan-300">Virality {Math.round(item.virality_score || 0)}{item.assigned_slot ? ` · Slot ${item.assigned_slot.slot_number}` : ''}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewClip({
                      id: item.clip_id || item.id,
                      title: item.title,
                      duration: item.duration || 15,
                      virality_score: item.virality_score || 0,
                      thumbnail_path: item.thumbnail,
                      output_path: item.preview_mp4_url || item.output_path || '',
                      status: item.status || 'rendered',
                    })}
                    className="flex items-center justify-center gap-2 rounded-xl border border-cyan-900/70 bg-cyan-950/30 px-2 py-2 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-900/50"
                  ><Play className="h-3 w-3" />Preview</button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const response = await fetch('/api/v1/youtube/upload', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            clip_id: item.clip_id || item.id,
                            title: item.title,
                            description: item.hook_text || item.title,
                            tags: ['Shorts', 'Viral', 'Trending'],
                            include_attribution: true,
                            platforms: ['youtube'],
                          }),
                        });
                        const result = await response.json();
                        if (!response.ok) throw new Error(result.detail || result.error || 'Publish request failed');
                        if (!result.video_id) {
                          setOauthBanner({ type: 'error', text: result.message || 'YouTube OAuth is not connected on the backend; this was not published.' });
                          return;
                        }
                        setOauthBanner({ type: 'success', text: `Published “${item.title}” to YouTube Shorts.` });
                        await loadStatus(true);
                      } catch (error: any) {
                        setOauthBanner({ type: 'error', text: error.message || 'Could not publish this Short.' });
                      }
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl bg-red-700/80 px-2 py-2 text-[11px] font-semibold text-white hover:bg-red-600"
                  ><Youtube className="h-3 w-3" />Publish</button>
                </div>
                <InstagramManualPrepButton
                  clip={item}
                  compact
                  className="mt-2 w-full flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-600/80 to-purple-600/80 hover:from-pink-500 hover:to-purple-500 px-2 py-2 text-[11px] font-semibold text-white transition"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Autonomous Daemon Execution Log */}
      {status?.logs && status.logs.length > 0 && (
        <div className="p-5 rounded-3xl bg-[#0f111a] border border-emerald-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Autonomous Daemon Execution Log</span>
            </h3>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-2.5 py-0.5 rounded-full border border-emerald-800">
              {status.logs.length} Event{status.logs.length === 1 ? '' : 's'} Recorded
            </span>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {status.logs.map((log: any) => (
              <div
                key={log.id}
                className="p-2.5 rounded-xl bg-[#161926] border border-gray-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono text-gray-500 shrink-0">{log.timestamp}</span>
                  <span className="px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 font-mono text-[10px] shrink-0">
                    Slot #{log.slot}
                  </span>
                  <span className="text-emerald-300 font-semibold truncate">{log.message}</span>
                  <span className="text-gray-400 truncate hidden md:inline">• {log.title}</span>
                </div>
                {log.youtube_url && (
                  <a
                    href={log.youtube_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-purple-300 hover:text-white underline shrink-0 flex items-center gap-1"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Trending Clip Digest */}
      <TrendingClipDigest compact />

      {/* Free Multi-Provider AI Harness Modal */}
      <AIModelHarnessModal
        isOpen={isAIHarnessOpen}
        onClose={() => setIsAIHarnessOpen(false)}
        activeProviderId={activeAIModel}
        onSelectProvider={(id) => {
          api.setActiveAIProvider(id);
          setActiveAIModel(id);
        }}
      />

      {/* In-App 1080x1920 Short Video Player Modal */}
      {previewClip && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="relative w-full max-w-sm rounded-3xl bg-[#0f111a] border border-purple-500/40 p-4 shadow-2xl flex flex-col items-center">
            <div className="w-full flex items-center justify-between pb-3 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                  1080×1920 Short Preview
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewClip(null)}
                className="p-1.5 rounded-lg bg-gray-800/80 hover:bg-gray-700 text-gray-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full my-3 aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-gray-800 relative shadow-inner">
              <video
                src={previewClip.output_path?.startsWith('http') || previewClip.output_path?.startsWith('/') ? previewClip.output_path : `/${previewClip.output_path}`}
                poster={previewClip.thumbnail_path}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
            </div>

            <div className="w-full space-y-2 text-left">
              <h4 className="text-xs font-bold text-white line-clamp-1">{previewClip.title}</h4>
              <div className="flex items-center justify-between text-[11px] font-mono text-gray-400">
                <span className="text-emerald-400 font-bold">Virality: {previewClip.virality_score}/100</span>
                <span>{previewClip.duration}s • 60 FPS</span>
              </div>
              {previewClip.status === 'published' && status?.oauth_ready && previewClip.youtube_video_id && (
                <a
                  href={`https://youtube.com/shorts/${previewClip.youtube_video_id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full mt-2 py-2 px-3 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold transition flex items-center justify-center gap-2"
                >
                  <Youtube className="w-4 h-4 fill-current" />
                  <span>Open on Your YouTube (@salviashu02)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <InstagramManualPrepButton
                clip={previewClip}
                className="w-full mt-2 py-2 px-3 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-bold transition flex items-center justify-center gap-2"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
