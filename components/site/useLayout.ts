'use client';

import { useSyncExternalStore } from 'react';

export type Layout = 'frame' | 'flow';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-layout'] });
  return () => observer.disconnect();
}
const read = (): Layout => (document.documentElement.dataset.layout === 'frame' ? 'frame' : 'flow');
const onServer = (): Layout => 'frame';

/**
 * Which of the two layouts the page is in: the fixed 1440x900 frame, or the flowing page for narrow screens.
 * A script in app/layout.tsx sets it on <html data-layout> before first paint and keeps it current.
 */
export function useLayout(): Layout {
  return useSyncExternalStore(subscribe, read, onServer);
}
