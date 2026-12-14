// Response helpers for the editor's Route Handlers: nothing they return may be cached or indexed.
import 'server-only';
import { NextResponse } from 'next/server';

export const PRIVATE_HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } as const;

/** A 303 (See Other) to a path on the deployment's fixed origin, never to an address taken from the request. */
export function redirectTo(origin: string, path: string) {
  return NextResponse.redirect(new URL(path, origin), { status: 303, headers: PRIVATE_HEADERS });
}

export function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
}
