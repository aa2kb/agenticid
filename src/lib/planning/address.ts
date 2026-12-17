/** Keeps the chosen agent (and other choices) in the address, so a reload or a shared link opens the same view. */
export function rememberAddress(values: Record<string, string | null>) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const text = params.toString();
  window.history.replaceState(
    window.history.state,
    "",
    text ? `${window.location.pathname}?${text}` : window.location.pathname,
  );
}
