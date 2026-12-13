// Mints a new SPOTIFY_REFRESH_TOKEN for /api/spotify.
//
// Usage: npm run spotify:token
// 1. The Spotify app must list REDIRECT_URI below under "Redirect URIs".
// 2. Open the printed URL, sign in as the account whose playback the site shows, and agree.
// 3. The new refresh token goes to the clipboard and is never printed.
//    Paste it into .env.local and the Vercel project (Production and Preview), then redeploy.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'

try {
  process.loadEnvFile('.env.local')
} catch {
  // Fall back to variables already in the environment.
}

const { SPOTIFY_CLIENT_ID: clientId, SPOTIFY_CLIENT_SECRET: clientSecret } = process.env
if (!clientId || !clientSecret) {
  console.error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env.local first.')
  process.exit(1)
}

// Spotify accepts plain http only on a loopback IP, not on "localhost".
const PORT = 8888
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`
const SCOPE = 'user-read-currently-playing'
const state = randomBytes(16).toString('hex')

const authorizeUrl = new URL('https://accounts.spotify.com/authorize')
authorizeUrl.search = new URLSearchParams({
  client_id: clientId,
  response_type: 'code',
  redirect_uri: REDIRECT_URI,
  scope: SCOPE,
  state,
  show_dialog: 'true'
}).toString()

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', REDIRECT_URI)
  if (url.pathname !== '/callback') {
    res.writeHead(404).end()
    return
  }

  const finish = (status, message, exitCode) => {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(message)
    console.log(message)
    server.close()
    process.exitCode = exitCode
  }

  if (url.searchParams.get('state') !== state) return finish(400, 'State mismatch, run the script again.', 1)
  const code = url.searchParams.get('code')
  if (!code) return finish(400, `Spotify returned: ${url.searchParams.get('error') ?? 'no code'}`, 1)

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI })
  })
  const body = await response.json()
  if (!response.ok || !body.refresh_token) {
    return finish(502, `Token exchange failed with ${response.status}: ${body.error ?? ''} ${body.error_description ?? ''}`, 1)
  }

  execFileSync('pbcopy', { input: body.refresh_token })
  finish(200, `Done. The new refresh token (scope: ${body.scope}) is on the clipboard. You can close this tab.`, 0)
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Waiting on ${REDIRECT_URI}. Open this URL to authorize:\n\n${authorizeUrl}\n`)
})
