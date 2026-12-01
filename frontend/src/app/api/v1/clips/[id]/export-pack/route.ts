import { NextResponse } from 'next/server';
import { INITIAL_CLIPS } from '@/lib/seedData';

const LANGUAGES = [
  { code: 'es', name: 'Spanish', tag: '#Shorts #Viral #Espanol' },
  { code: 'hi', name: 'Hindi', tag: '#Shorts #Viral #HindiGaming' },
  { code: 'pt', name: 'Portuguese', tag: '#Shorts #Viral #Brasil' },
  { code: 'fr', name: 'French', tag: '#Shorts #Viral #France' },
  { code: 'de', name: 'German', tag: '#Shorts #Viral #Deutsch' },
  { code: 'ar', name: 'Arabic', tag: '#Shorts #Viral #Arabic' },
  { code: 'ja', name: 'Japanese', tag: '#Shorts #Viral #Japan' },
  { code: 'ko', name: 'Korean', tag: '#Shorts #Viral #Korea' },
  { code: 'id', name: 'Indonesian', tag: '#Shorts #Viral #Indonesia' },
  { code: 'it', name: 'Italian', tag: '#Shorts #Viral #Italia' },
];

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json().catch(() => ({}));
    const clip = INITIAL_CLIPS.find((c) => c.id === params.id);
    const title = String(body?.title || clip?.title || 'Viral Gaming Moment').trim();
    const hook = String(body?.hook_text || clip?.hook_text || 'WAIT FOR THE ENDING! 😱').trim();
    const description = String(body?.description || clip?.description || title).trim();
    const tags: string[] = Array.isArray(body?.tags) ? body.tags : clip?.tags || ['#Shorts', '#Viral', '#Gaming'];
    const cleanTags = tags.map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ');
    const mobileTitle = title.length > 58 ? `${title.slice(0, 55)}...` : title;

    const srt = `1\n00:00:00,000 --> 00:00:03,000\n${hook}\n\n2\n00:00:03,000 --> 00:00:08,000\n${title}\n`;

    const exportPack = {
      youtube_shorts: {
        title: mobileTitle.includes('#Shorts') ? mobileTitle : `${mobileTitle} #Shorts`.slice(0, 100),
        description: `${hook}\n\n${description}\n\n${cleanTags} #Shorts`,
        category_id: '20',
      },
      instagram_reels: {
        caption: `${hook}\n\n${title}\n${description}\n\n${cleanTags} #reels #explorepage #viralreels`,
      },
      tiktok: {
        caption: `${hook} ${mobileTitle} ${cleanTags} #fyp #foryou #gaming`,
      },
      x_thread: [
        `1/ ${hook}\n\n${mobileTitle}`,
        `2/ Full breakdown: ${description}\n\n${cleanTags}`,
      ],
      linkedin: {
        post: `${title}\n\nKey takeaway: high-retention short-form storytelling in under 15 seconds.\n\n${cleanTags}`,
      },
    };

    const localizations = LANGUAGES.map((lang) => ({
      language_code: lang.code,
      language: lang.name,
      localized_title: `[${lang.code.toUpperCase()}] ${mobileTitle}`.slice(0, 100),
      localized_description: `${hook}\n\n${description}\n\n${lang.tag}`,
    }));

    return NextResponse.json({
      success: true,
      clip_id: params.id,
      mobile_title_ok: title.length <= 58,
      title_length: title.length,
      srt,
      export_pack: exportPack,
      localizations,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Export pack failed' }, { status: 500 });
  }
}
