import { NextResponse } from 'next/server'

// Spotify's Web API is blocked for accounts without Premium, so "now playing"
// comes from Last.fm, which scrobbles Spotify playback through its own connection.
// Last.fm API keys do not expire, and the recent-tracks feed needs no user token.
const LASTFM_USER = process.env.LASTFM_USERNAME
const LASTFM_API_KEY = process.env.LASTFM_API_KEY

const IDLE = { isPlaying: false, songUrl: null, name: null, artist: null }

// A short cache keeps bursts of visitors to one Last.fm call while still tracking song changes.
export const revalidate = 30

interface LastfmTrack {
  name: string
  artist: { '#text': string }
  '@attr'?: { nowplaying?: string }
}

export async function GET() {
  if (!LASTFM_USER || !LASTFM_API_KEY) {
    return NextResponse.json({ error: 'Last.fm credentials are not set.' }, { status: 500 })
  }

  const url = new URL('https://ws.audioscrobbler.com/2.0/')
  url.search = new URLSearchParams({
    method: 'user.getrecenttracks',
    user: LASTFM_USER,
    api_key: LASTFM_API_KEY,
    format: 'json',
    limit: '1'
  }).toString()

  try {
    const response = await fetch(url, { next: { revalidate } })
    const body = await response.json()
    // Last.fm reports errors in the body, sometimes with a 200 status.
    if (!response.ok || body.error) {
      throw new Error(`Last.fm responded with ${response.status}: ${body.message ?? 'unknown error'}`)
    }

    const tracks: LastfmTrack | LastfmTrack[] | undefined = body.recenttracks?.track
    const latest = Array.isArray(tracks) ? tracks[0] : tracks
    if (latest?.['@attr']?.nowplaying !== 'true') {
      return NextResponse.json(IDLE)
    }

    const name = latest.name
    const artist = latest.artist['#text']
    return NextResponse.json({
      isPlaying: true,
      songUrl: `https://open.spotify.com/search/${encodeURIComponent(`${name} ${artist}`)}`,
      name,
      artist
    })
  } catch (error) {
    console.error('Error fetching Last.fm now playing:', error)
    return NextResponse.json({ error: 'Failed to fetch current song.' }, { status: 500 })
  }
}
