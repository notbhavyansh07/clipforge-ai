'use client';

import React, { useState } from 'react';
import { Download, ExternalLink, Instagram } from 'lucide-react';
import { Clip } from '@/lib/types';

export interface InstagramPrepClip extends Partial<Clip> {
  id?: string;
  clip_id?: string;
  preview_mp4_url?: string;
  public_url?: string;
  source_creator?: string;
  creator_name?: string;
}

function cleanHashtag(value: string): string {
  const body = value.replace(/^#+/, '').replace(/[^A-Za-z0-9_]/g, '');
  return body ? `#${body}` : '';
}

export function buildInstagramManualPack(clip: InstagramPrepClip, creatorName?: string) {
  const title = String(clip.title || 'ClipForge moment').replace(/#shorts/gi, '').trim();
  const hook = String(clip.hook_text || '').trim();
  const description = String(clip.description || '').trim();
  const creator = String(creatorName || clip.source_creator || clip.creator_name || '').trim();

  const captionParts = [hook || title];
  if (description && description.toLowerCase() !== title.toLowerCase() && description.toLowerCase() !== hook.toLowerCase()) {
    captionParts.push(description);
  }
  if (creator) captionParts.push(`Credit: ${creator}`);
  captionParts.push('What would you do in this moment?');

  const rawTags = Array.isArray(clip.tags) ? clip.tags : [];
  const tags = Array.from(new Set(rawTags
    .map((tag) => cleanHashtag(String(tag)))
    .filter((tag) => tag && !/^#(shorts?|viral|trending|fyp|foryou|reels?|explorepage|viralreels)$/i.test(tag))));
  if (creator) tags.push(cleanHashtag(creator.replace(/^@/, '')));
  if (!tags.some((tag) => /gaming/i.test(tag))) tags.push('#Gaming');
  tags.push('#Reels');
  const hashtags = Array.from(new Set(tags)).slice(0, 5);
  const caption = `${captionParts.join('\n\n')}\n\n${hashtags.join(' ')}`;

  const pack = [
    `POST TITLE\n${title}`,
    `\nCAPTION (copy/paste)\n${caption}`,
    `\nHASHTAGS\n${hashtags.join(' ')}`,
    `\nCREDIT\n${creator || 'Confirm and credit the original creator where appropriate.'}`,
    '\nCOVER SUGGESTION\nChoose a clear frame with the main subject visible and keep key text away from the screen edges.',
    '\nBEFORE POSTING\nReview rights/permission, attribution, caption accuracy, and audio/music suitability. No caption or hashtag set can guarantee reach.',
  ].join('\n');

  return { title, caption, hashtags, pack };
}

interface Props {
  clip: InstagramPrepClip;
  creatorName?: string;
  className?: string;
  compact?: boolean;
}

export default function InstagramManualPrepButton({ clip, creatorName, className, compact = false }: Props) {
  const [message, setMessage] = useState('');

  const prepare = async () => {
    const clipId = clip.id || clip.clip_id;
    const rawPath = clip.preview_mp4_url || clip.public_url || clip.output_path || '';
    const streamUrl = clipId ? `/api/v1/clips/${encodeURIComponent(clipId)}/stream` : '';
    const videoUrl = /^https?:\/\//i.test(rawPath)
      ? rawPath
      : rawPath.startsWith('/api/v1/clips/')
        ? rawPath
        : streamUrl;
    if (!videoUrl) {
      setMessage('This clip has no downloadable video path yet.');
      return;
    }

    const { title, caption, pack } = buildInstagramManualPack(clip, creatorName);
    const instagramTab = window.open('https://www.instagram.com/reels/create/', '_blank', 'noopener,noreferrer');

    let copied = false;
    try {
      await navigator.clipboard.writeText(caption);
      copied = true;
    } catch {}

    const baseName = (clipId || title || 'clipforge-clip').replace(/[^a-z0-9_-]/gi, '_');
    const videoLink = document.createElement('a');
    videoLink.href = videoUrl;
    videoLink.download = `${baseName}.mp4`;
    videoLink.rel = 'noopener';
    document.body.appendChild(videoLink);
    videoLink.click();
    videoLink.remove();

    const metadataUrl = URL.createObjectURL(new Blob([pack], { type: 'text/plain;charset=utf-8' }));
    const metadataLink = document.createElement('a');
    metadataLink.href = metadataUrl;
    metadataLink.download = `${baseName}_instagram_post.txt`;
    document.body.appendChild(metadataLink);
    metadataLink.click();
    metadataLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(metadataUrl), 1000);

    setMessage(`${copied ? 'Caption copied. ' : 'Post details saved in the text file. '}Video and posting notes downloaded.${instagramTab ? ' Instagram opened for manual upload.' : ' Allow pop-ups to open Instagram.'}`);
  };

  return (
    <div className="space-y-1">
      <button type="button" onClick={prepare} className={className}>
        <Instagram className={compact ? 'h-3 w-3' : 'h-4 w-4'} />
        <span>{compact ? 'Download + IG post kit' : 'Download clip + Instagram post kit'}</span>
        {compact ? <ExternalLink className="h-3 w-3" /> : <Download className="h-4 w-4" />}
      </button>
      {message && <p className="text-[10px] text-emerald-300" role="status" aria-live="polite">{message}</p>}
    </div>
  );
}
