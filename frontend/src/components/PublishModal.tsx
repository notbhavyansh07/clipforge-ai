'use client';

import React, { useState } from 'react';
import {
  X,
  Youtube,
  CheckCircle2,
  Loader2,
  Download,
  Copy,
  Check,
  ExternalLink,
  Share2,
  Film,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Clip, Video } from '@/lib/types';
import { api } from '@/lib/api';
import { generateDaVinciEDL, generateDaVinciFCPXML, downloadFile } from '@/lib/davinciExport';

interface PublishModalProps {
  clip: Clip;
  video: Video;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function PublishModal({ clip, video, isOpen, onClose, onSuccess }: PublishModalProps) {
  const [title, setTitle] = useState(clip.title || '');
  const [description, setDescription] = useState(
    clip.description ||
      `Watch this insane GTA moment! 🔥\n\nCredit: ${video.creator_name || 'Original Streamer'}\n#Shorts #GTA #Gaming #Viral`
  );
  const [tags, setTags] = useState<string>(clip.tags?.join(', ') || '#Shorts, #Viral, #Gaming, #GTA');
  const [includeAttribution, setIncludeAttribution] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [copiedDesc, setCopiedDesc] = useState(false);
  const [publishedData, setPublishedData] = useState<any | null>(null);
  const [directStudioTriggered, setDirectStudioTriggered] = useState(false);

  if (!isOpen) return null;

  const publicClipUrl = clip.public_url || '';
  const downloadUrl = /^https?:\/\//i.test(publicClipUrl)
    ? publicClipUrl
    : publicClipUrl.startsWith('/api/v1/clips/')
      ? publicClipUrl
      : `/api/v1/clips/${encodeURIComponent(clip.id)}/stream`;
  const publishedVideoId = publishedData?.youtube_video_id || publishedData?.video_id || publishedData?.youtube?.video_id;
  const publishedUrl = publishedData?.youtube_url || publishedData?.video_url || publishedData?.youtube?.url ||
    (publishedVideoId ? `https://youtube.com/shorts/${publishedVideoId}` : null);
  const uploadConfirmed = Boolean(publishedVideoId && publishedData?.success !== false);

  const handleCopyTitle = () => {
    navigator.clipboard.writeText(title);
    setCopiedTitle(true);
    setTimeout(() => setCopiedTitle(false), 2000);
  };

  const handleCopyDesc = () => {
    const fullText = `${description}\n\n${tags}`;
    navigator.clipboard.writeText(fullText);
    setCopiedDesc(true);
    setTimeout(() => setCopiedDesc(false), 2000);
  };

  // Prepare a manual YouTube Studio upload; the user completes the final upload step there.
  const handleDirectStudioPublish = () => {
    // 1. Copy packaging to clipboard
    const fullText = `${title}\n\n${description}\n\n${tags}`;
    navigator.clipboard.writeText(fullText);
    setDirectStudioTriggered(true);

    // 2. Trigger MP4 download
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `${clip.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // 3. Open YouTube Studio Upload
    window.open('https://studio.youtube.com/channel/upload', '_blank');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setLoading(true);

      const res = await api.publishToYouTube({
        clip_id: clip.id,
        title: title.trim(),
        description: description.trim(),
        tags: tags.split(',').map((t) => t.trim()),
        include_attribution: includeAttribution,
        platforms: ['youtube'],
      });

      setPublishedData(res);
      if (res.youtube_video_id || res.video_id || res.youtube?.video_id) onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to upload or publish.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#10121a] border border-gray-800/90 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-white p-1.5 rounded-xl hover:bg-white/5 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-purple-600 via-pink-600 to-amber-500 text-white shadow-lg shadow-purple-600/20">
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              Publish & Export Short
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono font-bold border border-emerald-500/30">
                1080p 60FPS
              </span>
            </h2>
            <p className="text-xs text-gray-400">YouTube Shorts autopilot upload. Instagram preparation is manual only.</p>
          </div>
        </div>

        {/* 🚀 QUICK 1-CLICK STUDIO DROP (Guaranteed Direct Upload) */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-[#1a1429] via-[#141624] to-[#0f111c] border border-purple-800/50 mb-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Zap className="w-4 h-4 text-amber-400 fill-current" />
              <span>YouTube Studio Upload Prep</span>
            </div>
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-purple-900/60 text-purple-300 border border-purple-700/50">
              Manual final step
            </span>
          </div>
          <p className="text-[11px] text-gray-300 leading-relaxed">
            Downloads your rendered MP4, copies the title and description, and opens YouTube Studio so you can complete the upload.
          </p>
          <button
            type="button"
            onClick={handleDirectStudioPublish}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-red-600 via-pink-600 to-purple-600 hover:opacity-95 text-white text-xs font-black transition flex items-center justify-center gap-2 shadow-lg shadow-red-600/20"
          >
            <Youtube className="w-4 h-4 fill-current" />
            <span>Download MP4 &amp; Open YouTube Studio</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          {directStudioTriggered && (
            <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 pt-1 animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>MP4 downloading! Title &amp; description copied to clipboard. Drop video into Studio!</span>
            </div>
          )}
        </div>

        {publishedData ? (
          <div className="text-center py-5 space-y-4">
            <div className="w-14 h-14 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/40">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">{uploadConfirmed ? 'Published Successfully!' : 'YouTube upload not confirmed'}</h3>
              <p className="text-xs text-gray-300 mt-1 max-w-sm mx-auto leading-relaxed">
                {uploadConfirmed ? 'Clip published to YouTube Shorts.' : (publishedData?.message || 'No YouTube video ID was returned, so the clip was not marked as published.')}
              </p>
            </div>

            {/* Platform Results Split Cards */}
            <div className="space-y-2.5 text-left pt-1">
              {/* YouTube Result */}
              {uploadConfirmed && publishedUrl && (
                <div className="p-3.5 rounded-2xl bg-[#161826] border border-red-900/50 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-red-600 text-white">
                      <Youtube className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>YouTube Shorts</span>
                        <span className="text-[10px] text-emerald-400 bg-emerald-950 px-1.5 py-0.2 rounded font-mono font-bold">
                          UPLOADED
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-400">YouTube Shorts</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={publishedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-red-600/30"
                    >
                      <span>▶ Watch Short</span>
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Export Downloads & DaVinci Resolve */}
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  const edl = generateDaVinciEDL(clip, video);
                  downloadFile(edl, `${clip.title}_davinci.edl`, 'text/plain');
                }}
                className="py-2 px-3 rounded-xl bg-[#161826] hover:bg-[#1d2033] border border-gray-800 text-[11px] font-semibold text-gray-300 transition flex items-center justify-center gap-1.5"
              >
                <Film className="w-3.5 h-3.5 text-orange-400" />
                <span>DaVinci EDL</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const xml = generateDaVinciFCPXML(clip, video);
                  downloadFile(xml, `${clip.title}_davinci.xml`, 'application/xml');
                }}
                className="py-2 px-3 rounded-xl bg-[#161826] hover:bg-[#1d2033] border border-gray-800 text-[11px] font-semibold text-gray-300 transition flex items-center justify-center gap-1.5"
              >
                <Film className="w-3.5 h-3.5 text-blue-400" />
                <span>DaVinci XML</span>
              </button>
            </div>

            <div className="flex items-center justify-center gap-3 pt-3 border-t border-gray-800">
              <a
                href={downloadUrl}
                download={`${clip.title}.mp4`}
                className="px-4 py-2 rounded-xl bg-[#1f2235] hover:bg-[#282c44] text-white text-xs font-semibold transition flex items-center gap-1.5 border border-gray-700"
              >
                <Download className="w-4 h-4" />
                <span>Save MP4 File</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="rounded-xl border border-red-900/50 bg-red-950/20 px-3 py-2 text-xs text-gray-300">
              YouTube Shorts is the only automated publishing destination. Instagram uploads are always manual.
            </div>

            {/* Title Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-300">Viral Short Title</label>
                <button
                  type="button"
                  onClick={handleCopyTitle}
                  className="text-[11px] text-purple-400 hover:text-purple-300 flex items-center gap-1 font-mono"
                >
                  {copiedTitle ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedTitle ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#161826] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition"
                required
              />
              <div className="flex items-center justify-between mt-1 text-[10px] font-mono">
                <span className={title.length <= 58 ? 'text-emerald-400' : 'text-amber-400'}>
                  {title.length <= 58
                    ? `Mobile Shorts Feed OK (${title.length}/58 chars)`
                    : `Mobile Feed truncates after 58 chars (${title.length}/58)`}
                </span>
                <span className="text-gray-500">Preview: {title.slice(0, 55)}{title.length > 55 ? '...' : ''}</span>
              </div>
            </div>

            {/* Description Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-300">Description &amp; Attribution</label>
                <button
                  type="button"
                  onClick={handleCopyDesc}
                  className="text-[11px] text-purple-400 hover:text-purple-300 flex items-center gap-1 font-mono"
                >
                  {copiedDesc ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedDesc ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full bg-[#161826] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition leading-relaxed resize-none"
              />
            </div>

            {/* Attribution Toggle */}
            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={includeAttribution}
                onChange={(e) => setIncludeAttribution(e.target.checked)}
                className="rounded border-gray-700 bg-gray-900 text-purple-600 focus:ring-0 w-4 h-4"
              />
              <span className="text-xs text-gray-300">
                Include original streamer attribution ({video.creator_name || 'Original Streamer'})
              </span>
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/60 text-xs text-red-300">
                {error}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-800 flex-wrap">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch(`/api/v1/clips/${clip.id}/export-pack`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title,
                        hook_text: clip.hook_text,
                        description,
                        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
                      }),
                    });
                    const data = await res.json();
                    downloadFile(`${clip.id}_export_pack_10lang.json`, JSON.stringify(data, null, 2), 'application/json');
                  } catch {}
                }}
                className="px-3.5 py-2 rounded-xl text-[11px] font-mono font-bold bg-[#161826] hover:bg-[#1e2236] text-cyan-300 border border-cyan-500/30 transition flex items-center gap-1.5"
                title="Download YouTube metadata pack + 10-language localizations + SRT"
              >
                <Download className="w-3.5 h-3.5" />
                <span>YouTube Pack + 10-Lang + SRT</span>
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-400 hover:text-white transition"
                >
                  Cancel
                </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 via-pink-600 to-amber-500 hover:opacity-95 text-white transition flex items-center gap-2 shadow-lg shadow-purple-600/30 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Publish to YouTube</span>
                  </>
                )}
              </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
