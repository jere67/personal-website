'use client';

import { useEffect, useState } from 'react';
import type { NowPlaying as NowPlayingData } from '@/app/api/now-playing/route';

const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'narrow' });

/** "5m ago", "3h ago", "yesterday", "4d ago", from a timestamp in milliseconds. */
function timeAgo(playedAt: number, now: number): string {
  const minutes = Math.round((playedAt - now) / 60_000);
  if (minutes > -60) return relativeTime.format(Math.min(minutes, -1), 'minute');
  const hours = Math.round(minutes / 60);
  if (hours > -24) return relativeTime.format(hours, 'hour');
  return relativeTime.format(Math.round(hours / 24), 'day');
}

type Shown = { label: string; song: string | null; url: string | null; live: boolean };
const IDLE: Shown = { label: 'Now playing', song: 'Nothing right now', url: null, live: false };

/** What Jeremy is listening to, or listened to last, from /api/now-playing. */
export function NowPlaying() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/now-playing')
      .then((response) => {
        if (!response.ok) throw new Error(`Now-playing route returned ${response.status}`);
        return response.json();
      })
      .then((data: NowPlayingData) => {
        if (cancelled) return;
        if (data.status === 'idle' || !data.name || !data.artist) { setShown(IDLE); return; }
        const live = data.status === 'playing';
        const ago = !live && data.playedAt ? `, ${timeAgo(data.playedAt, Date.now())}` : '';
        setShown({ label: live ? 'Now playing' : `Last played${ago}`, song: `${data.name} - ${data.artist}`, url: data.songUrl, live });
      })
      .catch((error) => {
        console.error('Error fetching now playing:', error);
        if (!cancelled) setShown(IDLE);
      });
    return () => { cancelled = true; };
  }, []);

  const { label, song, url, live } = shown ?? { ...IDLE, song: null };
  return (
    <p className="np">
      <i className={live ? 'tick' : 'tick off'} />
      {label}
      {song && (url ? <a href={url} rel="noopener" target="_blank">{song}</a> : <span>{song}</span>)}
    </p>
  );
}
