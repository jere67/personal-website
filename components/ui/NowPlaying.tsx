"use client"
import React, { useEffect, useState } from 'react'
import { FaSoundcloud, FaSpotify } from 'react-icons/fa6'
import type { NowPlaying as NowPlayingData } from '@/app/api/now-playing/route'

const IDLE: NowPlayingData = { status: 'idle', service: null, songUrl: null, name: null, artist: null, playedAt: null }

// Brand icon, color and size per service; Spotify is the default when idle.
// The SoundCloud mark is wide and short, so it gets more width to match the round Spotify mark.
const SERVICES = {
  soundcloud: { Icon: FaSoundcloud, color: 'text-[#FF5500]', size: 'w-5 h-4' },
  spotify: { Icon: FaSpotify, color: 'text-[#1DB954]', size: 'w-4 h-4' }
} as const

const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'narrow' })

// "5m ago", "3h ago", "yesterday", "4d ago", from a timestamp in milliseconds.
function timeAgo(playedAt: number, now: number): string {
  const minutes = Math.round((playedAt - now) / 60_000)
  if (minutes > -60) return relativeTime.format(Math.min(minutes, -1), 'minute')
  const hours = Math.round(minutes / 60)
  if (hours > -24) return relativeTime.format(hours, 'hour')
  return relativeTime.format(Math.round(hours / 24), 'day')
}

const NowPlaying: React.FC = () => {
  const [nowPlaying, setNowPlaying] = useState<NowPlayingData | null>(null)
  const [playedAgo, setPlayedAgo] = useState<string | null>(null)

  useEffect(() => {
    const fetchNowPlaying = async () => {
      try {
        const response = await fetch('/api/now-playing')
        if (!response.ok) throw new Error(`Now-playing route returned ${response.status}`)
        const data: NowPlayingData = await response.json()
        setNowPlaying(data)
        setPlayedAgo(data.playedAt ? timeAgo(data.playedAt, Date.now()) : null)
      } catch (error) {
        console.error('Error fetching now playing:', error)
        setNowPlaying(IDLE)
      }
    }

    fetchNowPlaying()
  },[])

  const status = nowPlaying?.status ?? 'idle'
  const isPlaying = status === 'playing'
  const label = status === 'last-played'
    ? `Last Played${playedAgo ? ` · ${playedAgo}` : ''}`
    : 'Currently Playing'
  const { Icon, color, size } = SERVICES[nowPlaying?.service ?? 'spotify']
  const song = nowPlaying?.name && nowPlaying.artist ? nowPlaying : null

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">{label}</span>
      <div className="bg-neutral-900/30 border border-neutral-800/60 rounded-full pr-4 pl-1 py-1 hover:border-neutral-600 transition-colors">
        {nowPlaying && (
          <div className="flex items-center gap-3 px-1 py-0.5">
            <Icon
              className={`${size} shrink-0 transition-colors duration-500 ${
                isPlaying ? `${color} animate-pulse` : song ? color : 'text-neutral-600'
              }`}
            />

            {song ? (
              song.songUrl ? (
                <a
                  href={song.songUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-neutral-300 hover:text-white transition-colors truncate max-w-[200px] md:max-w-[300px]"
                  title={`${song.name} by ${song.artist}`}
                >
                  {song.name} <span className="text-neutral-500">— {song.artist}</span>
                </a>
              ) : (
                <span
                  className="text-xs font-mono text-neutral-300 truncate max-w-[200px] md:max-w-[300px]"
                  title={`${song.name} by ${song.artist}`}
                >
                  {song.name} <span className="text-neutral-500">— {song.artist}</span>
                </span>
              )
            ) : (
              <span className="text-[10px] md:text-xs font-mono text-neutral-600 uppercase tracking-widest">
                System Idle
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default NowPlaying
