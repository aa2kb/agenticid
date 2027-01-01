const prefix = "/api/console";

/** Clerk and page guards must return a browser to the screen, never to its JSON endpoint. */
export function screenUrl(url: URL): URL {
  const screen = new URL(url);
  if (screen.pathname === prefix || screen.pathname.startsWith(`${prefix}/`)) {
    screen.pathname = screen.pathname.slice(prefix.length) || "/";
  }
  return screen;
}
