import { NextResponse } from 'next/server'
export const fetchCache = 'force-no-store'

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET
const REFRESH_TOKEN = process.env.SPOTIFY_REFRESH_TOKEN

const BASIC = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')
// additional_types=episode makes podcasts return an item too; without it, item is null for them.
const NOW_PLAYING_ENDPOINT = 'https://api.spotify.com/v1/me/player/currently-playing?additional_types=episode'
const TOKEN_ENDPOINT = 'https://accounts.spotify.com/api/token'

const IDLE = { isPlaying: false, songUrl: null, name: null, artist: null }

async function getAccessToken() {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${BASIC}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: REFRESH_TOKEN as string
    })
  })
  if (!response.ok) {
    // The body names the cause, e.g. invalid_grant "Refresh token revoked" or invalid_client.
    const body = await response.text()
    throw new Error(`Spotify token refresh responded with ${response.status}: ${body.slice(0, 200)}`)
  }
  const data = await response.json()
  return data.access_token as string
}

export async function GET() {
  if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN) {
    return NextResponse.json({ error: 'Spotify API credentials are not set.'}, { status: 500 })
  }

  try {
    const accessToken = await getAccessToken()
    const response = await fetch(NOW_PLAYING_ENDPOINT, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    })

    if (!response.ok && response.status !== 204) {
      throw new Error(`Spotify now-playing API responded with ${response.status} ${response.statusText}`)
    }

    // 204 means nothing is playing; item is also null during ads and private sessions.
    const playback = response.status === 204 ? null : await response.json()
    const item = playback?.item
    if (!item) {
      return NextResponse.json(IDLE)
    }

    return NextResponse.json({
      isPlaying: Boolean(playback.is_playing),
      songUrl: item.external_urls?.spotify ?? null,
      name: item.name ?? null,
      // Tracks list artists; podcast episodes have a show instead.
      artist: item.type === 'episode'
        ? item.show?.name ?? null
        : item.artists?.map((artist: { name: string }) => artist.name).join(', ') ?? null
    })
  } catch (error) {
    console.error('Error fetching Spotify data:', error)
    return NextResponse.json({ error: 'Failed to fetch current song.' }, { status: 500 })
  }
}