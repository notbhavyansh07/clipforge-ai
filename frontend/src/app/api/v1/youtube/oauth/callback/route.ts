import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL('/autopilot', request.url);
  url.searchParams.set('oauth', 'error');
  url.searchParams.set('reason', 'OAuth now completes through the backend callback. Start again from the Authorize button.');
  return NextResponse.redirect(url);
}
