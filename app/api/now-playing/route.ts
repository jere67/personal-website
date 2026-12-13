import { NextResponse } from 'next/server'

// The footer music widget reads the public ListenBrainz feeds for this user, which need no key.
// ListenBrainz imports Spotify plays from every device through its own Spotify connection.
// Spotify's and SoundCloud's own APIs are paywalled (Spotify Premium, SoundCloud Artist Pro).
// The importer reaches each user only every so often, so live plays rarely show and
// "last played" can lag behind by an hour or more.
const LISTENBRAINZ_USER = 'jere67'
const API_BASE = `https://api.listenbrainz.org/1/user/${LISTENBRAINZ_USER}`

export type MusicService = 'soundcloud' | 'spotify'

export interface NowPlaying {
  // playing: live right now. last-played: the most recent finished play. idle: no data.
  status: 'playing' | 'last-played' | 'idle'
  service: MusicService | null
  songUrl: string | null
  name: string | null
  artist: string | null
  // When a last-played song was played, in milliseconds since the epoch.
  playedAt: number | null
}

const IDLE: NowPlaying = { status: 'idle', service: null, songUrl: null, name: null, artist: null, playedAt: null }

// A short cache keeps bursts of visitors to one upstream call while still tracking song changes.
export const revalidate = 30

interface Listen {
  listened_at?: number
  track_metadata: {
    track_name: string
    artist_name: string
    additional_info?: {
      origin_url?: string
      // Scrobbler clients send a label such as "SoundCloud"; the Spotify importer sends "spotify.com".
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

function detectService(info: Listen['track_metadata']['additional_info'], origin: URL | null): MusicService | null {
  const hints = [info?.music_service_name, info?.music_service, origin?.hostname].join(' ').toLowerCase()
  if (hints.includes('soundcloud')) return 'soundcloud'
  if (hints.includes('spotify')) return 'spotify'
  return null
}

function toSong(listen: Listen) {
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

  return { service, songUrl, name, artist }
}

async function firstListen(path: string): Promise<Listen | undefined> {
  const response = await fetch(`${API_BASE}/${path}`, {
    headers: { 'User-Agent': 'personal-website-now-playing/1.0' },
    next: { revalidate }
  })
  if (!response.ok) {
    throw new Error(`ListenBrainz ${path} responded with ${response.status} ${response.statusText}`)
  }
  const { payload } = await response.json()
  return payload?.listens?.[0]
}

export async function GET() {
  try {
    const live = await firstListen('playing-now')
    if (live) {
      return NextResponse.json({ status: 'playing', ...toSong(live), playedAt: null } satisfies NowPlaying)
    }

    const last = await firstListen('listens?count=1')
    if (last) {
      const playedAt = last.listened_at ? last.listened_at * 1000 : null
      return NextResponse.json({ status: 'last-played', ...toSong(last), playedAt } satisfies NowPlaying)
    }

    return NextResponse.json(IDLE)
  } catch (error) {
    console.error('Error fetching ListenBrainz listens:', error)
    return NextResponse.json({ error: 'Failed to fetch current song.' }, { status: 500 })
  }
}
