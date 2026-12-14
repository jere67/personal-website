// Starts signing in: remembers a fresh state and PKCE verifier in a short-lived cookie and sends the browser to
// GitHub (lib/auth/github.ts). GitHub sends it back to ./callback.
import { connection, NextResponse } from 'next/server';
import { getAuthSetup } from '@/lib/auth';
import { SIGN_IN_SECONDS, packSignIn, startSignIn } from '@/lib/auth/github';
import { jsonResponse, PRIVATE_HEADERS } from '@/lib/auth/responses';

export async function GET() {
  // Every request needs its own random state: never prerender this.
  await connection();
  const setup = getAuthSetup();
  if (!setup.ok) return jsonResponse({ error: 'Signing in is not available on this deployment.' }, 503);
  const { config } = setup;
  const start = await startSignIn(config);
  const response = NextResponse.redirect(start.url, { status: 303, headers: PRIVATE_HEADERS });
  response.cookies.set(config.cookies.oauth, packSignIn(start), {
    httpOnly: true,
    secure: config.secureCookies,
    // Lax: the cookie must come back on GitHub's top-level redirect to the callback.
    sameSite: 'lax',
    path: '/',
    maxAge: SIGN_IN_SECONDS,
  });
  return response;
}
