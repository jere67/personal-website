export const ROUTES = ['home', 'about', 'projects', 'experience'] as const;
export type Route = (typeof ROUTES)[number];
export const pathOf = (route: Route) => (route === 'home' ? '/' : `/${route}`);

/**
 * Browser tab titles, from the owner's name in the content. The metadata of each address uses them, and each
 * page's `<main data-title>` carries its title for the scene engine, which sets it when it changes page
 * (lib/descent/engine.js).
 */
export const titleOf = (route: Route, siteName: string) =>
  route === 'home' ? siteName : `${route[0].toUpperCase()}${route.slice(1)} - ${siteName}`;
