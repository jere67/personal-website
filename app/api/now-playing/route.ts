import { NextResponse } from 'next/server'

// Spotify blocks its Web API for accounts without Premium, so "now playing" comes
// from ListenBrainz, which imports Spotify playback (including the current track)
// through its own connection. The playing-now feed is public and needs no key.
const LISTENBRAINZ_USER = 'jere67'
const PLAYING_NOW_URL = `https://api.listenbrainz.org/1/user/${LISTENBRAINZ_USER}/playing-now`

const IDLE = { isPlaying: false, songUrl: null, name: null, artist: null }

// A short cache keeps bursts of visitors to one upstream call while still tracking song changes.
export const revalidate = 30

interface PlayingNowListen {
  track_metadata: {
    track_name: string
    artist_name: string
    additional_info?: { origin_url?: string }
  }
}

export async function GET() {
  try {
    const response = await fetch(PLAYING_NOW_URL, {
      headers: { 'User-Agent': 'personal-website-now-playing/1.0' },
      next: { revalidate }
    })
    if (!response.ok) {
      throw new Error(`ListenBrainz responded with ${response.status} ${response.statusText}`)
    }

    const { payload } = await response.json()
    const listen: PlayingNowListen | undefined = payload?.listens?.[0]
    if (!listen) {
      return NextResponse.json(IDLE)
    }

    const { track_name: name, artist_name: artist, additional_info } = listen.track_metadata
    const originUrl = additional_info?.origin_url
    return NextResponse.json({
      isPlaying: true,
      songUrl: originUrl?.startsWith('https://open.spotify.com/')
        ? originUrl
        : `https://open.spotify.com/search/${encodeURIComponent(`${name} ${artist}`)}`,
      name,
      artist
    })
  } catch (error) {
    console.error('Error fetching ListenBrainz now playing:', error)
    return NextResponse.json({ error: 'Failed to fetch current song.' }, { status: 500 })
  }
}
