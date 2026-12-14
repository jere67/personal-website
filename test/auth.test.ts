// Tests for signing in (lib/auth): the deployment rules, the session token, and the GitHub OAuth flow against a
// stubbed fetch. Nothing here talks to GitHub.
// Usage: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SignJWT } from 'jose';
import { authSetupOf, OWNER_GITHUB_ID, type AuthConfig } from '../lib/auth/config.ts';
import { AUTHORIZE_URL, finishSignIn, packSignIn, startSignIn, TOKEN_URL, unpackSignIn, USER_URL } from '../lib/auth/github.ts';
import { createSessionToken, SESSION_SECONDS, verifySessionToken } from '../lib/auth/session.ts';

const SECRET = Buffer.alloc(32, 7).toString('base64');
const ENV = { GITHUB_CLIENT_ID: 'test-client', GITHUB_CLIENT_SECRET: 'test-secret', SESSION_SECRET: SECRET };

function localConfig(): AuthConfig {
  const setup = authSetupOf(ENV);
  assert.ok(setup.ok);
  return setup.config;
}

test('the origin, redirect URI and cookies come from a fixed list per deployment', () => {
  const local = authSetupOf(ENV);
  assert.ok(local.ok);
  assert.equal(local.config.origin, 'http://localhost:3000');
  assert.equal(local.config.redirectUri, 'http://localhost:3000/api/auth/github/callback');
  assert.equal(local.config.secureCookies, false);
  assert.deepEqual(local.config.cookies, { session: 'editor-session', oauth: 'editor-oauth' });

  const production = authSetupOf({ ...ENV, VERCEL: '1', VERCEL_ENV: 'production' });
  assert.ok(production.ok);
  assert.equal(production.config.redirectUri, 'https://www.jeremymoon.dev/api/auth/github/callback');
  assert.equal(production.config.secureCookies, true);
  assert.deepEqual(production.config.cookies, { session: '__Host-session', oauth: '__Host-oauth' });

  assert.deepEqual(authSetupOf({ ...ENV, VERCEL: '1', VERCEL_ENV: 'preview' }), { ok: false, reason: 'preview' });
  assert.deepEqual(authSetupOf({ ...ENV, VERCEL: '1', VERCEL_ENV: 'development' }), { ok: false, reason: 'preview' });
});

test('missing or empty variables make sign-in unavailable, naming them', () => {
  assert.deepEqual(authSetupOf({}), { ok: false, reason: 'missing', missing: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'SESSION_SECRET'] });
  assert.deepEqual(authSetupOf({ ...ENV, GITHUB_CLIENT_SECRET: '' }), { ok: false, reason: 'missing', missing: ['GITHUB_CLIENT_SECRET'] });
  assert.deepEqual(authSetupOf({ ...ENV, SESSION_SECRET: Buffer.alloc(16).toString('base64') }), { ok: false, reason: 'weak-secret' });
});

test('a session token verifies for the owner until it expires', async () => {
  const { sessionKey, origin } = localConfig();
  const now = Date.UTC(2026, 11, 13, 12);
  const token = await createSessionToken({ id: OWNER_GITHUB_ID, login: 'jere67' }, sessionKey, origin, now);
  assert.deepEqual(await verifySessionToken(token, sessionKey, origin, now + 1000), { id: OWNER_GITHUB_ID, login: 'jere67' });
  assert.equal(await verifySessionToken(token, sessionKey, origin, now + SESSION_SECONDS * 1000 + 1000), null, 'expired');
  assert.equal(await verifySessionToken(token, sessionKey, 'https://www.jeremymoon.dev', now), null, 'another origin');
  assert.equal(await verifySessionToken(token, Buffer.alloc(32, 8), origin, now), null, 'another key');
  assert.equal(await verifySessionToken(undefined, sessionKey, origin, now), null);
  assert.equal(await verifySessionToken('garbage', sessionKey, origin, now), null);
});

test('a tampered, unsigned or other-account token is refused', async () => {
  const { sessionKey, origin } = localConfig();
  const token = await createSessionToken({ id: OWNER_GITHUB_ID, login: 'jere67' }, sessionKey, origin);
  const [header, payload, signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), login: 'x' })).toString('base64url');
  assert.equal(await verifySessionToken(`${header}.${forged}.${signature}`, sessionKey, origin), null, 'tampered payload');
  const flipped = signature.slice(0, -2) + (signature.endsWith('A') ? 'BA' : 'AA');
  assert.equal(await verifySessionToken(`${header}.${payload}.${flipped}`, sessionKey, origin), null, 'tampered signature');
  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${payload}.`;
  assert.equal(await verifySessionToken(none, sessionKey, origin), null, 'alg none');
  const other = await createSessionToken({ id: 12345, login: 'someone' }, sessionKey, origin);
  assert.equal(await verifySessionToken(other, sessionKey, origin), null, 'validly signed, other account');
  const noExpiry = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(String(OWNER_GITHUB_ID)).setAudience(origin).setIssuedAt().sign(sessionKey);
  assert.equal(await verifySessionToken(noExpiry, sessionKey, origin), null, 'no expiry');
});

test('starting sign-in asks GitHub for no scopes, with state and an S256 PKCE challenge', async () => {
  const config = localConfig();
  const { url, state, verifier } = await startSignIn(config);
  assert.equal(`${url.origin}${url.pathname}`, AUTHORIZE_URL);
  assert.equal(url.searchParams.get('client_id'), 'test-client');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:3000/api/auth/github/callback');
  assert.equal(url.searchParams.get('state'), state);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  const challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  assert.equal(url.searchParams.get('code_challenge'), challenge);
  assert.equal(url.searchParams.has('scope'), false);
  assert.equal(verifier.length, 43);
  assert.deepEqual(unpackSignIn(packSignIn({ state, verifier })), { state, verifier });
  assert.equal(unpackSignIn('nonsense'), null);
  assert.equal(unpackSignIn(undefined), null);
  const second = await startSignIn(config);
  assert.notEqual(second.state, state);
});

type Call = { url: string; init?: RequestInit };
function stubFetch(responses: { token?: unknown; tokenStatus?: number; user?: unknown; userStatus?: number; fail?: 'token' | 'user' }) {
  const calls: Call[] = [];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === TOKEN_URL) {
      if (responses.fail === 'token') throw new TypeError('fetch failed');
      return Response.json(responses.token, { status: responses.tokenStatus ?? 200 });
    }
    if (url === USER_URL) {
      if (responses.fail === 'user') throw new TypeError('fetch failed');
      return Response.json(responses.user, { status: responses.userStatus ?? 200 });
    }
    throw new Error(`Unexpected request to ${url}`);
  }) as typeof fetch;
  return { fetcher, calls };
}

const expected = { state: 's'.repeat(43), verifier: 'v'.repeat(43) };
const callback = (query: Record<string, string>) => ({ params: new URLSearchParams(query), expected });

test('the owner signs in: the code and verifier are exchanged, and the account id is checked', async () => {
  const { fetcher, calls } = stubFetch({ token: { access_token: 'gho_x', token_type: 'bearer', scope: '' }, user: { id: OWNER_GITHUB_ID, login: 'jere67' } });
  const result = await finishSignIn(localConfig(), callback({ code: 'c0de', state: expected.state }), fetcher);
  assert.deepEqual(result, { ok: true, owner: { id: OWNER_GITHUB_ID, login: 'jere67' } });
  assert.equal(calls.length, 2);
  const body = new URLSearchParams(String(calls[0].init?.body));
  assert.equal(body.get('code'), 'c0de');
  assert.equal(body.get('code_verifier'), expected.verifier);
  assert.equal(body.get('client_id'), 'test-client');
  assert.equal(body.get('client_secret'), 'test-secret');
  assert.equal(body.get('redirect_uri'), 'http://localhost:3000/api/auth/github/callback');
  assert.equal(new Headers(calls[1].init?.headers).get('authorization'), 'Bearer gho_x');
});

test('a wrong or missing state stops before GitHub is asked anything', async () => {
  const { fetcher, calls } = stubFetch({});
  assert.deepEqual(await finishSignIn(localConfig(), callback({ code: 'c', state: 'x'.repeat(43) }), fetcher), { ok: false, reason: 'state' });
  assert.deepEqual(await finishSignIn(localConfig(), callback({ code: 'c' }), fetcher), { ok: false, reason: 'state' });
  assert.deepEqual(
    await finishSignIn(localConfig(), { params: new URLSearchParams({ code: 'c', state: expected.state }), expected: null }, fetcher),
    { ok: false, reason: 'state' },
  );
  assert.equal(calls.length, 0);
});

test('another GitHub account is refused', async () => {
  const { fetcher } = stubFetch({ token: { access_token: 'gho_y' }, user: { id: 1, login: 'octocat' } });
  assert.deepEqual(await finishSignIn(localConfig(), callback({ code: 'c', state: expected.state }), fetcher), { ok: false, reason: 'not-owner', login: 'octocat' });
  // The login alone is never enough: an account that took the owner's login has another id.
  const { fetcher: impostor } = stubFetch({ token: { access_token: 'gho_z' }, user: { id: 2, login: 'jere67' } });
  assert.equal((await finishSignIn(localConfig(), callback({ code: 'c', state: expected.state }), impostor)).ok, false);
});

test('GitHub errors and declines end the sign-in without a session', async () => {
  const config = localConfig();
  const ok = { code: 'c', state: expected.state };
  // GitHub reports a bad code as HTTP 200 with an error body.
  const badCode = stubFetch({ token: { error: 'bad_verification_code', error_description: 'The code passed is incorrect or expired.' } });
  const result = await finishSignIn(config, callback(ok), badCode.fetcher);
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.reason, 'github');
  assert.equal(badCode.calls.length, 1, 'the user endpoint is not called without a token');
  for (const responses of [
    { tokenStatus: 500, token: {} },
    { fail: 'token' as const },
    { token: { access_token: 'gho_x' }, userStatus: 401, user: { message: 'Bad credentials' } },
    { token: { access_token: 'gho_x' }, fail: 'user' as const },
    { token: { access_token: 'gho_x' }, user: { login: 'jere67' } },
  ]) {
    const outcome = await finishSignIn(config, callback(ok), stubFetch(responses).fetcher);
    assert.equal(!outcome.ok && outcome.reason, 'github', JSON.stringify(responses));
  }
  const declined = stubFetch({});
  assert.deepEqual(await finishSignIn(config, callback({ error: 'access_denied', state: expected.state }), declined.fetcher), { ok: false, reason: 'declined' });
  assert.equal(declined.calls.length, 0);
});
