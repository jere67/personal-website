// Signing in with GitHub: the OAuth web flow for an OAuth app, with PKCE (S256), asking for no scopes.
//
// 1. startSignIn makes a random `state` and PKCE verifier and the github.com authorization URL. The caller keeps
//    state and verifier in a short-lived httpOnly cookie and sends the browser to the URL.
// 2. GitHub sends the browser back to the callback with `code` and `state`. finishSignIn checks the state against
//    the cookie, exchanges the code (with the verifier) for an access token, reads the account with it, and accepts
//    only the owner's numeric id. The token is used for that one request and never stored.
//
// No scopes: the editor needs only the account id, which GitHub's /user returns for any token.
// Written against GitHub's documentation for authorizing OAuth apps: PKCE with S256 is supported ("plain" is not),
// and the token endpoint answers JSON when asked with `Accept: application/json`. It reports failures such as a
// bad or expired code as HTTP 200 with an `error` field, so the body is checked, not only the status.
//
// Plain TypeScript with no Next.js imports. `fetch` is passed in, so `node --test` covers it with stubs.
import { OWNER_GITHUB_ID } from './config.ts';
import type { Owner } from './session.ts';

export const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const USER_URL = 'https://api.github.com/user';

/** How long the browser may take on github.com before the sign-in has to start again. */
export const SIGN_IN_SECONDS = 10 * 60;

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function challengeOf(verifier: string) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export interface SignInStart {
  url: URL;
  /** Keep both, httpOnly, until the callback. */
  state: string;
  verifier: string;
}

export async function startSignIn(client: Pick<OAuthClient, 'clientId' | 'redirectUri'>): Promise<SignInStart> {
  const state = randomToken();
  // 32 random bytes make a 43-character verifier, the minimum RFC 7636 allows, with 256 bits of entropy.
  const verifier = randomToken();
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', client.clientId);
  url.searchParams.set('redirect_uri', client.redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', await challengeOf(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('allow_signup', 'false');
  return { url, state, verifier };
}

/** The state cookie's value: state and verifier together, so neither can arrive without the other. */
export const packSignIn = ({ state, verifier }: Pick<SignInStart, 'state' | 'verifier'>) => `${state}.${verifier}`;
export function unpackSignIn(value: string | undefined): { state: string; verifier: string } | null {
  const match = value?.match(/^([\w-]{43})\.([\w-]{43})$/);
  return match ? { state: match[1], verifier: match[2] } : null;
}

export type SignInResult =
  | { ok: true; owner: Owner }
  /** The browser came back without a matching sign-in in progress: expired, opened twice, or forged. */
  | { ok: false; reason: 'state' }
  /** The person declined on github.com. */
  | { ok: false; reason: 'declined' }
  /** GitHub refused the code or could not be reached. `detail` is for the server log only. */
  | { ok: false; reason: 'github'; detail: string }
  /** A real GitHub account, but not the owner's. No session is created. */
  | { ok: false; reason: 'not-owner'; login: string };

export interface Callback {
  /** The callback URL's query. */
  params: URLSearchParams;
  /** The unpacked state cookie, or null when there was none. */
  expected: { state: string; verifier: string } | null;
}

function sameString(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function finishSignIn(client: OAuthClient, callback: Callback, fetcher: typeof fetch): Promise<SignInResult> {
  const { params, expected } = callback;
  const state = params.get('state');
  if (!expected || !state || !sameString(state, expected.state)) return { ok: false, reason: 'state' };
  if (params.get('error') === 'access_denied') return { ok: false, reason: 'declined' };
  if (params.has('error')) return { ok: false, reason: 'github', detail: `authorize: ${params.get('error')}` };
  const code = params.get('code');
  if (!code) return { ok: false, reason: 'github', detail: 'authorize: no code' };

  let accessToken: string;
  try {
    const response = await fetcher(TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: client.clientId,
        client_secret: client.clientSecret,
        code,
        redirect_uri: client.redirectUri,
        code_verifier: expected.verifier,
      }),
    });
    const body = (await response.json().catch(() => null)) as { access_token?: unknown; error?: unknown } | null;
    if (!response.ok || !body || typeof body.access_token !== 'string' || !body.access_token) {
      return { ok: false, reason: 'github', detail: `token: HTTP ${response.status} ${String(body?.error ?? 'no access token')}` };
    }
    accessToken = body.access_token;
  } catch (error) {
    return { ok: false, reason: 'github', detail: `token: ${describe(error)}` };
  }

  try {
    const response = await fetcher(USER_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${accessToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
        // GitHub's REST API refuses requests without a User-Agent.
        'User-Agent': 'site-editor',
      },
    });
    const user = (await response.json().catch(() => null)) as { id?: unknown; login?: unknown } | null;
    if (!response.ok || !user || typeof user.id !== 'number' || typeof user.login !== 'string') {
      return { ok: false, reason: 'github', detail: `user: HTTP ${response.status}` };
    }
    if (user.id !== OWNER_GITHUB_ID) return { ok: false, reason: 'not-owner', login: user.login };
    return { ok: true, owner: { id: user.id, login: user.login } };
  } catch (error) {
    return { ok: false, reason: 'github', detail: `user: ${describe(error)}` };
  }
}
