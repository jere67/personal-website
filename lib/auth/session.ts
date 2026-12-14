// The editor's session: a stateless cookie holding a JWT signed with HMAC-SHA-256 (jose) under SESSION_SECRET.
// Nothing is stored on the server. A session names the GitHub account it was issued to and expires after
// SESSION_SECONDS; rotating SESSION_SECRET ends every session at once.
//
// Every check verifies the signature (HS256 only), the expiry, the audience (the origin it was issued for, so a
// cookie minted for one deployment is not accepted by another that shares the secret) and that the account is the
// owner's. A validly signed token for any other account is refused.
//
// Plain TypeScript with no Next.js imports, so `node --test` covers it directly.
import { jwtVerify, SignJWT } from 'jose';
import { OWNER_GITHUB_ID } from './config.ts';

/**
 * Eight hours. There is no server-side session list, so a stolen cookie cannot be revoked short of rotating the
 * secret; a short life bounds that. Signing in again costs one click: GitHub remembers that the owner has
 * authorized the app and sends them straight back.
 */
export const SESSION_SECONDS = 8 * 60 * 60;

export interface Owner {
  id: number;
  login: string;
}

export async function createSessionToken(
  user: Owner,
  key: Uint8Array,
  audience: string,
  now: number = Date.now(),
): Promise<string> {
  const issuedAt = Math.floor(now / 1000);
  return new SignJWT({ login: user.login })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(user.id))
    .setAudience(audience)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_SECONDS)
    .sign(key);
}

/** The owner the token names, or null when it is missing, forged, expired, for another origin or another user. */
export async function verifySessionToken(
  token: string | undefined,
  key: Uint8Array,
  audience: string,
  now: number = Date.now(),
): Promise<Owner | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      audience,
      currentDate: new Date(now),
      requiredClaims: ['sub', 'exp', 'iat'],
    });
    if (payload.sub !== String(OWNER_GITHUB_ID)) return null;
    return { id: OWNER_GITHUB_ID, login: typeof payload.login === 'string' ? payload.login : '' };
  } catch {
    return null;
  }
}
