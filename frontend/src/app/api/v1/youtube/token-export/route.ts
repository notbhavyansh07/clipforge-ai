import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { error: 'Refresh-token export is disabled. Complete OAuth through the backend callback instead.' },
    { status: 410 }
  );
}
