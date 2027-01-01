// Console screens sit at the root ("/" is the console home); there is no /app path.
const screens =
  /^\/(agents|calendar|databases|drive|inbox|items|keys|org-chart|repositories|search|settings|tasks|webhooks|sign-in|rsvp|demo)(\/|$)/;

/** True for the address of a console screen. */
export const isScreen = (path: string): boolean => path === "/" || screens.test(path);
