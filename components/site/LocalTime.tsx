'use client';

import { useEffect, useState } from 'react';

/** The time where Jeremy is, to the minute. Empty until the browser has rendered it, so the server's clock never shows. */
export function LocalTime({ timeZone }: { timeZone: string }) {
  // Which zone the text was formatted for: a clock for a zone the page no longer names is not shown.
  const [time, setTime] = useState({ zone: '', text: '' });

  useEffect(() => {
    let format: Intl.DateTimeFormat;
    try {
      format = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    } catch {
      // Not a time zone (only while the editor's live preview shows a half-typed one): no clock rather than a broken page.
      return;
    }
    const tick = () => setTime({ zone: timeZone, text: format.format(new Date()) });
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [timeZone]);

  return <span className="f-sub">{time.zone === timeZone ? time.text : ''}</span>;
}
