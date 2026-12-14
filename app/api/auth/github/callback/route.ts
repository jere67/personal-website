// Where GitHub sends the browser back after signing in. Checks the sign-in (lib/auth/github.ts), and only for the
// owner's account sets the session cookie. Either way it ends on /edit, which explains any refusal.
import { type NextRequest } from 'next/server';
import { getAuthSetup } from '@/lib/auth';
import { finishSignIn, unpackSignIn } from '@/lib/auth/github';
import { jsonResponse, redirectTo } from '@/lib/auth/responses';
import { createSessionToken, SESSION_SECONDS } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const setup = getAuthSetup();
  if (!setup.ok) return jsonResponse({ error: 'Signing in is not available on this deployment.' }, 503);
  const { config } = setup;
  const result = await finishSignIn(
    config,
    { params: request.nextUrl.searchParams, expected: unpackSignIn(request.cookies.get(config.cookies.oauth)?.value) },
    fetch,
  );

  if (!result.ok) {
    if (result.reason === 'github') console.error(`Sign-in: GitHub refused the sign-in (${result.detail}).`);
    if (result.reason === 'not-owner') console.warn(`Sign-in: refused GitHub account "${result.login}", which is not the owner.`);
    const response = redirectTo(config.origin, `/edit?signin=${result.reason}`);
    // The state is single-use; a failed attempt starts over.
    response.cookies.delete({ name: config.cookies.oauth, path: '/', secure: config.secureCookies });
    return response;
  }

  const response = redirectTo(config.origin, '/edit');
  response.cookies.delete({ name: config.cookies.oauth, path: '/', secure: config.secureCookies });
  response.cookies.set(config.cookies.session, await createSessionToken(result.owner, config.sessionKey, config.origin), {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  });
  return response;
}
