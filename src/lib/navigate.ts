/** Full page loads (not client navigation): after sign-in or sign-out the server must read the new session cookie. */
export function loadPage(path: string, { replace = false } = {}): void {
  if (replace) window.location.replace(path);
  else window.location.assign(path);
}
