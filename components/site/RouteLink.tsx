import type { ReactNode } from 'react';
import { pathOf, type Route } from '@/lib/assets';

/**
 * A link to one of the site's four pages.
 * All four are in the document at once; the scene engine catches a click on any `a[data-route]`, plays the jump
 * and swaps the address itself (lib/descent/engine.js). So this is a plain anchor, not next/link: a router
 * navigation would change the page under the engine and skip the jump. Until the engine has loaded, the anchor
 * simply loads the page it points at.
 */
export function RouteLink({ to, className, tab = false, children }: { to: Route; className?: string; tab?: boolean; children: ReactNode }) {
  return (
    <a href={pathOf(to)} className={className} data-route={to} data-tab={tab ? '' : undefined}>
      {children}
    </a>
  );
}
