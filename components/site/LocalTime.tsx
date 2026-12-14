'use client';

import { useEffect, useState } from 'react';

/** The time where Jeremy is, to the minute. Empty until the browser has rendered it, so the server's clock never shows. */
export function LocalTime({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState('');

  useEffect(() => {
    const format = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    const tick = () => setTime(format.format(new Date()));
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [timeZone]);

  return <span className="f-sub">{time}</span>;
}
