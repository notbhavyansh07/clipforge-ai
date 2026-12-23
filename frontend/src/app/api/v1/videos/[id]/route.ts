import { NextResponse } from 'next/server';
import { INITIAL_VIDEOS } from '@/lib/seedData';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const video = INITIAL_VIDEOS.find((v) => v.id === params.id);
  if (video) {
    return NextResponse.json(video, {
      headers: {
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      },
    });
  }

  if (params.id.startsWith('vid-')) {
    const isUpload = params.id.startsWith('vid-upload-') || params.id.startsWith('vid-local-');
    return NextResponse.json({
      id: params.id,
      title: isUpload ? 'Uploaded Gameplay Project' : 'Imported Trending Stream',
      source_type: isUpload ? 'upload' : 'youtube',
      duration: isUpload ? 120 : 180,
      fps: 60,
      width: 1920,
      height: 1080,
      has_permission: true,
      creator_name: isUpload ? 'Local Upload' : 'Trending Creator',
      status: 'ready',
      is_live: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  return NextResponse.json({ detail: 'Video not found' }, { status: 404 });
}
