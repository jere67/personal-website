// Static files under public/space/v1 are served with an immutable cache header (next.config.js).
// A changed file goes under a new version folder; then this is the one place to point at it.
export const IMG = '/space/v1/img/';

export const ROUTES = ['home', 'about', 'projects', 'experience'] as const;
export type Route = (typeof ROUTES)[number];
export const pathOf = (route: Route) => (route === 'home' ? '/' : `/${route}`);
/** Browser tab titles. The scene engine sets the same strings when it changes page (lib/descent/engine.js). */
export const titleOf = (route: Route) => (route === 'home' ? 'Jeremy Moon' : `${route[0].toUpperCase()}${route.slice(1)} - Jeremy Moon`);
