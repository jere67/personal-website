"use client"
import React, { useEffect, useState } from 'react'
import { FaSoundcloud, FaSpotify } from 'react-icons/fa6'
import type { MusicService } from '@/app/api/now-playing/route'

interface NowPlayingData {
  isPlaying: boolean;
  service: MusicService | null;
  songUrl: string | null;
  name: string | null;
  artist: string | null;
}

const IDLE: NowPlayingData = { isPlaying: false, service: null, songUrl: null, name: null, artist: null }

// Brand icon, color and size per service; SoundCloud is the default when idle.
// The SoundCloud mark is wide and short, so it gets more width to match the round Spotify mark.
const SERVICES = {
  soundcloud: { Icon: FaSoundcloud, color: 'text-[#FF5500]', size: 'w-5 h-4' },
  spotify: { Icon: FaSpotify, color: 'text-[#1DB954]', size: 'w-4 h-4' }
} as const

const NowPlaying: React.FC = () => {
  const [nowPlaying, setNowPlaying] = useState<NowPlayingData | null>(null)

  useEffect(() => {
    const fetchNowPlaying = async () => {
      try {
        const response = await fetch('/api/now-playing')
        if (!response.ok) throw new Error(`Now-playing route returned ${response.status}`)
        const data: NowPlayingData = await response.json()
        setNowPlaying(data)
      } catch (error) {
        console.error('Error fetching now playing:', error)
        setNowPlaying(IDLE)
      }
    }

    fetchNowPlaying()
  },[])

  if (!nowPlaying) return null

  const { Icon, color, size } = SERVICES[nowPlaying.service ?? 'soundcloud']

  return (
    <div className="flex items-center gap-3 px-1 py-0.5">
      <Icon
        className={`${size} shrink-0 transition-colors duration-500 ${
          nowPlaying.isPlaying ? `${color} animate-pulse` : 'text-neutral-600'
        }`} 
      />
      
      {nowPlaying.isPlaying && nowPlaying.name && nowPlaying.artist ? (
        nowPlaying.songUrl ? (
          <a 
            href={nowPlaying.songUrl} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="text-xs font-mono text-neutral-300 hover:text-white transition-colors truncate max-w-[200px] md:max-w-[300px]"
            title={`${nowPlaying.name} by ${nowPlaying.artist}`}
          >
            {nowPlaying.name} <span className="text-neutral-500">— {nowPlaying.artist}</span>
          </a>
        ) : (
          <span
            className="text-xs font-mono text-neutral-300 truncate max-w-[200px] md:max-w-[300px]"
            title={`${nowPlaying.name} by ${nowPlaying.artist}`}
          >
            {nowPlaying.name} <span className="text-neutral-500">— {nowPlaying.artist}</span>
          </span>
        )
      ) : (
        <span className="text-[10px] md:text-xs font-mono text-neutral-600 uppercase tracking-widest">
          System Idle
        </span>
      )}
    </div>
  )
}

export default NowPlaying