// The editor's access gate, for server code. requireOwner() is the one check every mutation runs itself: each
// Server Action and each Route Handler that changes or uploads anything calls it first, whatever the page that
// shows the control has already checked. It reads the request through next/headers, which works in both.
//
// Nothing under app/(site) may import this: reading cookies or headers would make the public pages render per
// request.
import 'server-only';
import { cookies, headers } from 'next/headers';
import { authSetupOf, type AuthConfig, type AuthSetup } from './config';
import { verifySessionToken, type Owner } from './session';

export type { Owner };

/** Sign-in's configuration for this deployment, or why sign-in is unavailable. */
export function getAuthSetup(): AuthSetup {
  const { VERCEL, VERCEL_ENV, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET } = process.env;
  return authSetupOf({ VERCEL, VERCEL_ENV, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET });
}

/** The signed-in owner, or null. For rendering; mutations use requireOwner(). */
export async function currentOwner(): Promise<Owner | null> {
  const setup = getAuthSetup();
  if (!setup.ok) return null;
  const { config } = setup;
  return verifySessionToken((await cookies()).get(config.cookies.session)?.value, config.sessionKey, config.origin);
}

export type Denial = 'unavailable' | 'origin' | 'signed-out';

/** Thrown by requireOwner(). Callers turn it into a refusal: a typed result or an HTTP status. */
export class AccessDenied extends Error {
  readonly reason: Denial;
  readonly status: 401 | 403 | 503;
  constructor(reason: Denial) {
    super(
      reason === 'unavailable'
        ? 'Signing in is not available on this deployment.'
        : reason === 'origin'
          ? 'This request did not come from the editor.'
          : 'Sign in again: there is no valid session.',
    );
    this.name = 'AccessDenied';
    this.reason = reason;
    this.status = reason === 'unavailable' ? 503 : reason === 'origin' ? 403 : 401;
  }
}

/**
 * Passes only a request that comes from the editor's own origin (its `Origin` header equals the deployment's fixed
 * origin; a request without one is refused) and carries a valid session for the owner. Throws AccessDenied otherwise.
 *
 * Next.js checks Server Actions' Origin against their Host itself, but lets requests without an Origin through,
 * and Route Handlers get no check at all; this one applies the same rule to both.
 */
export async function requireOwner(): Promise<{ owner: Owner; config: AuthConfig }> {
  const setup = getAuthSetup();
  if (!setup.ok) throw new AccessDenied('unavailable');
  const { config } = setup;
  if ((await headers()).get('origin') !== config.origin) throw new AccessDenied('origin');
  const owner = await verifySessionToken((await cookies()).get(config.cookies.session)?.value, config.sessionKey, config.origin);
  if (!owner) throw new AccessDenied('signed-out');
  return { owner, config };
}
