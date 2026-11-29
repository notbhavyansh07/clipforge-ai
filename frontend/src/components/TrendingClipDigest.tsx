'use client';

import React, { useEffect, useState } from 'react';
import { Flame, Loader2, Play, RefreshCw, Sparkles, Youtube } from 'lucide-react';
import { api } from '@/lib/api';

interface DigestItem {
  clip_id: string;
  title: string;
  source_creator?: string;
  virality_score?: number;
  thumbnail?: string;
  preview_mp4_url?: string;
  output_path?: string;
  duration?: number;
  assigned_slot?: { slot_number: number; slot_date_ist: string } | null;
}

export default function TrendingClipDigest({ compact = false }: { compact?: boolean }) {
  const [items, setItems] = useState<DigestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<DigestItem | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const data = await api.getTrendDigest();
      setItems(Array.isArray(data?.clips) ? data.clips.slice(0, compact ? 6 : 9) : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const publish = async (item: DigestItem) => {
    try {
      setBusyId(item.clip_id);
      await api.publishToYouTube({
        clip_id: item.clip_id,
        title: item.title,
        include_attribution: true,
        platforms: ['youtube'],
      });
      await load();
    } catch (err: any) {
      alert(err.message || 'Publish failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300" />
            Trending Clip Digest
          </h2>
          <p className="text-[11px] text-gray-400">Fresh backend-rendered 9:16 Shorts ranked by virality.</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="p-2 rounded-xl bg-[#151726] border border-gray-800 text-gray-300 hover:text-white"
          title="Refresh digest"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading && items.length === 0 ? (
        <div className="text-xs text-gray-500 font-mono py-6 text-center">Loading digest…</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-gray-500 border border-dashed border-gray-800 rounded-2xl p-6 text-center">
          Discovery worker is filling the queue. Fresh Shorts will appear here once rendered.
        </div>
      ) : (
        <div className={`grid gap-3 ${compact ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 md:grid-cols-3'}`}>
          {items.map((item) => (
            <article key={item.clip_id} className="rounded-2xl border border-white/10 bg-[#12141e] p-3 space-y-2">
              <div className="flex gap-3">
                <div className="w-14 h-20 rounded-lg overflow-hidden bg-black shrink-0">
                  {item.thumbnail ? (
                    <img src={item.thumbnail} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-purple-950" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1 text-[10px] font-mono text-amber-300">
                    <Flame className="w-3 h-3" />
                    <span>{Math.round(item.virality_score || 0)}</span>
                    {item.assigned_slot && <span className="text-purple-300">· Slot #{item.assigned_slot.slot_number}</span>}
                  </div>
                  <h3 className="text-xs font-bold text-white line-clamp-2">{item.title}</h3>
                  <p className="text-[10px] text-gray-400 truncate">{item.source_creator || 'Creator'}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(item)}
                  className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-[#1a1d2e] text-purple-200 border border-purple-900/40"
                >
                  <span className="inline-flex items-center gap-1 justify-center w-full">
                    <Play className="w-3 h-3" /> Preview
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => publish(item)}
                  disabled={busyId === item.clip_id}
                  className="flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-red-600/80 text-white"
                >
                  {busyId === item.clip_id ? (
                    <Loader2 className="w-3 h-3 animate-spin mx-auto" />
                  ) : (
                    <span className="inline-flex items-center gap-1 justify-center w-full">
                      <Youtube className="w-3 h-3" /> Publish
                    </span>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="w-full max-w-xs rounded-2xl bg-[#0f111a] border border-purple-500/30 p-3" onClick={(e) => e.stopPropagation()}>
            <video
              src={preview.preview_mp4_url || (preview.output_path?.startsWith('/') ? preview.output_path : `/${preview.output_path || ''}`)}
              poster={preview.thumbnail}
              controls
              autoPlay
              playsInline
              className="w-full aspect-[9/16] rounded-xl bg-black object-cover"
            />
            <p className="text-xs text-white font-bold mt-2 line-clamp-2">{preview.title}</p>
          </div>
        </div>
      )}
    </section>
  );
}
