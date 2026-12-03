import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let fileName = 'Uploaded Video Project';
    let creatorName = 'Local Upload';
    let creatorUrl: string | undefined;
    let hasPermission = true;

    if (contentType.includes('application/json')) {
      const body = await request.json().catch(() => ({}));
      fileName = String(body?.filename || fileName);
      creatorName = String(body?.creator_name || creatorName);
      creatorUrl = body?.creator_url ? String(body.creator_url) : undefined;
      hasPermission = body?.has_permission !== false;
    } else {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      if (file?.name) fileName = file.name;
      creatorName = (formData.get('creator_name') as string) || creatorName;
      creatorUrl = (formData.get('creator_url') as string) || undefined;
      hasPermission = formData.get('has_permission') !== 'false';
    }

    const newVideo = {
      id: `vid-upload-${Date.now()}`,
      title: fileName.replace(/\.[^/.]+$/, ''),
      source_type: 'upload',
      duration: 120,
      fps: 60,
      width: 1920,
      height: 1080,
      has_permission: hasPermission,
      creator_name: creatorName,
      creator_url: creatorUrl,
      status: 'ready',
      is_live: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    return NextResponse.json(newVideo);
  } catch (error: any) {
    return NextResponse.json(
      { detail: error.message || 'Upload ingest failed' },
      { status: 500 }
    );
  }
}
