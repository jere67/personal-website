import { NextResponse } from 'next/server'

// "Now playing" comes from the public ListenBrainz playing-now feed for this user, which needs no key.
// SoundCloud has no public now-playing API, so the Web Scrobbler browser extension sends
// SoundCloud (and Spotify web player) plays to ListenBrainz the moment they start.
// ListenBrainz's own Spotify connection also feeds it, but only every hour or so.
const LISTENBRAINZ_USER = 'jere67'
const PLAYING_NOW_URL = `https://api.listenbrainz.org/1/user/${LISTENBRAINZ_USER}/playing-now`

export type MusicService = 'soundcloud' | 'spotify'

const IDLE = { isPlaying: false, service: null, songUrl: null, name: null, artist: null }

// A short cache keeps bursts of visitors to one upstream call while still tracking song changes.
export const revalidate = 30

interface PlayingNowListen {
  track_metadata: {
    track_name: string
    artist_name: string
    additional_info?: {
      origin_url?: string
      // Web Scrobbler sends a label such as "SoundCloud"; the Spotify importer sends "spotify.com".
      music_service_name?: string
      music_service?: string
    }
  }
}

const SERVICE_HOSTS: Record<MusicService, string> = {
  soundcloud: 'soundcloud.com',
  spotify: 'open.spotify.com'
}

function parseUrl(value: string | undefined): URL | null {
  try {
    return value ? new URL(value) : null
  } catch {
    return null
  }
}

function detectService(info: PlayingNowListen['track_metadata']['additional_info'], origin: URL | null): MusicService | null {
  const hints = [info?.music_service_name, info?.music_service, origin?.hostname].join(' ').toLowerCase()
  if (hints.includes('soundcloud')) return 'soundcloud'
  if (hints.includes('spotify')) return 'spotify'
  return null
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
    const origin = parseUrl(additional_info?.origin_url)
    const service = detectService(additional_info, origin)

    // Link only to the track on the service it was played on; fall back to a Spotify search for Spotify plays.
    let songUrl: string | null = null
    const host = service && SERVICE_HOSTS[service]
    const onServiceHost = !!host && (origin?.hostname === host || !!origin?.hostname.endsWith(`.${host}`))
    if (origin?.protocol === 'https:' && onServiceHost) {
      songUrl = origin.href
    } else if (service === 'spotify') {
      songUrl = `https://open.spotify.com/search/${encodeURIComponent(`${name} ${artist}`)}`
    }

    return NextResponse.json({ isPlaying: true, service, songUrl, name, artist })
  } catch (error) {
    console.error('Error fetching ListenBrainz now playing:', error)
    return NextResponse.json({ error: 'Failed to fetch current song.' }, { status: 500 })
  }
}
