/** "Contact email" from `contact_email`: the label the console shows, derived from the bare name. */
export function labelFromName(name: string): string {
  const spaced = name.replaceAll("_", " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
