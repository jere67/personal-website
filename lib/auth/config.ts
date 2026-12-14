// Who may sign in to the editor, from where, and with which settings: everything the sign-in reads from the
// environment, decided in one place.
//
// The editor has exactly one user, the site owner, identified by GitHub's numeric account id. Logins can be renamed
// and later taken by someone else; the id never changes.
//
// Addresses come from a fixed list, never from the request (its Host header or URL) or from the content: the OAuth
// redirect URI, the origin mutations must come from, and the address the editor checks the public pages at.
// - On Vercel's production deployment: https://www.jeremymoon.dev (the bare domain redirects there).
// - Off Vercel (next dev or next start on this machine): http://localhost:3000.
// - Anywhere else (Vercel preview deployments): sign-in is unavailable. Their addresses change with every push and
//   are not registered with the GitHub OAuth app.
// The two redirect URIs are registered with the GitHub OAuth app and are a fixed contract.
//
// This module is plain TypeScript with no Next.js imports, so `node --test` covers it with a stubbed environment.

/** The site owner's GitHub account id (login `jere67`). Public information. */
export const OWNER_GITHUB_ID = 85379750;

export const ORIGINS = {
  production: 'https://www.jeremymoon.dev',
  local: 'http://localhost:3000',
} as const;

export const CALLBACK_PATH = '/api/auth/github/callback';

/** The environment variables sign-in reads. Empty counts as missing. */
export type AuthEnv = Partial<
  Record<'VERCEL' | 'VERCEL_ENV' | 'GITHUB_CLIENT_ID' | 'GITHUB_CLIENT_SECRET' | 'SESSION_SECRET', string | undefined>
>;

/** Where the editor is running, and the one origin it accepts there. */
export type Deployment =
  | { kind: 'production'; origin: typeof ORIGINS.production }
  | { kind: 'local'; origin: typeof ORIGINS.local }
  | { kind: 'preview' };

export function deploymentOf(env: AuthEnv): Deployment {
  if (env.VERCEL_ENV === 'production') return { kind: 'production', origin: ORIGINS.production };
  if (!env.VERCEL) return { kind: 'local', origin: ORIGINS.local };
  return { kind: 'preview' };
}

export interface CookieNames {
  session: string;
  oauth: string;
}

export interface AuthConfig {
  origin: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  /** The key that signs session cookies: SESSION_SECRET decoded from base64, at least 32 bytes. */
  sessionKey: Uint8Array;
  /**
   * Cookies are Secure, with the `__Host-` prefix (which binds them to this exact host, over https, for the whole
   * site), whenever the origin is https. On http://localhost they are neither: Chrome and Firefox accept Secure
   * cookies there but Safari does not, and the prefix requires Secure.
   */
  secureCookies: boolean;
  cookies: CookieNames;
}

export type AuthSetup =
  | { ok: true; config: AuthConfig }
  | { ok: false; reason: 'preview' }
  | { ok: false; reason: 'missing'; missing: string[] }
  | { ok: false; reason: 'weak-secret' };

/** The minimum length of the decoded SESSION_SECRET: 256 bits, the size of the HMAC-SHA-256 key. */
const MIN_SECRET_BYTES = 32;

export function authSetupOf(env: AuthEnv): AuthSetup {
  const deployment = deploymentOf(env);
  if (deployment.kind === 'preview') return { ok: false, reason: 'preview' };
  const required = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'SESSION_SECRET'] as const;
  const missing = required.filter((name) => !env[name]);
  if (missing.length) return { ok: false, reason: 'missing', missing };
  const sessionKey = Uint8Array.from(Buffer.from(env.SESSION_SECRET!, 'base64'));
  if (sessionKey.length < MIN_SECRET_BYTES) return { ok: false, reason: 'weak-secret' };
  const secureCookies = deployment.origin.startsWith('https:');
  return {
    ok: true,
    config: {
      origin: deployment.origin,
      redirectUri: `${deployment.origin}${CALLBACK_PATH}`,
      clientId: env.GITHUB_CLIENT_ID!,
      clientSecret: env.GITHUB_CLIENT_SECRET!,
      sessionKey,
      secureCookies,
      cookies: secureCookies
        ? { session: '__Host-session', oauth: '__Host-oauth' }
        : { session: 'editor-session', oauth: 'editor-oauth' },
    },
  };
}
