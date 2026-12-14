'use client';

import { useEffect, useState } from 'react';

/** All-time hours from /api/wakatime; "--" until they arrive, and if the route fails. */
export function CodingHours() {
  const [hours, setHours] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/wakatime')
      .then((response) => {
        if (!response.ok) throw new Error(`WakaTime route returned ${response.status}`);
        return response.json();
      })
      .then((data: { total_seconds: number }) => {
        const total = Math.floor(Number(data.total_seconds) / 3600);
        if (!cancelled && Number.isFinite(total)) setHours(total);
      })
      .catch((error) => console.error('Error fetching coding hours:', error));
    return () => { cancelled = true; };
  }, []);

  return <>{hours === null ? '--' : hours.toLocaleString('en-US')}</>;
}
