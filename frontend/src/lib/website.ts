/** Adds https:// when there's no scheme, as the backend does. */
export function withScheme(url: string): string {
  const trimmed = url.trim();
  return trimmed.includes("://") ? trimmed : `https://${trimmed}`;
}

/** The address without its scheme or a trailing slash: harborhealth.example */
export function displayWebsite(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/\/$/, "");
}
