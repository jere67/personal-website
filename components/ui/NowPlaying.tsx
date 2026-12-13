"use client"
import React, { useEffect, useState } from 'react'
import { FaSpotify } from 'react-icons/fa6'

interface NowPlayingData {
  isPlaying: boolean;
  songUrl: string | null;
  name: string | null;
  artist: string | null;
}

const IDLE: NowPlayingData = { isPlaying: false, songUrl: null, name: null, artist: null }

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

  return (
    <div className="flex items-center gap-3 px-1 py-0.5">
      <FaSpotify 
        className={`w-4 h-4 transition-colors duration-500 ${
          nowPlaying.isPlaying ? 'text-[#1DB954] animate-pulse' : 'text-neutral-600'
        }`} 
      />
      
      {nowPlaying.isPlaying && nowPlaying.songUrl && nowPlaying.name && nowPlaying.artist ? (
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
        <span className="text-[10px] md:text-xs font-mono text-neutral-600 uppercase tracking-widest">
          System Idle
        </span>
      )}
    </div>
  )
}

export default NowPlaying