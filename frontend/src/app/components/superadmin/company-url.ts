/** Parts of a host that say nothing about the company: www.abc.com, api.abc.com */
const GENERIC = ['www', 'api', 'app', 'admin', 'auth', 'backend', 'static', 'gateway'];

/** "softbirds.vercel.app/" -> "https://softbirds.vercel.app" */
export function cleanUrl(value: string): string {
  const url = value.trim().replace(/\/+$/, '');
  return !url || /^[a-z]+:\/\//i.test(url) ? url : `https://${url}`;
}

/** Gateway name from a web address ("https://softbirds.vercel.app/" -> "softbirds") or from plain text ("Soft Birds" -> "soft-birds"). */
export function slugFrom(value: string): string {
  let text = value.trim();
  if (/:\/\/|^[^\s.]+(\.[^\s.]+)+$/.test(text)) {
    try {
      const labels = new URL(cleanUrl(text)).hostname.split('.');
      text = labels.find((label) => !GENERIC.includes(label)) ?? labels[0];
    } catch {
      // not a complete address yet: treat it as plain text
    }
  }
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '');
}

/** Accepts "api/users", "/api/users" or the full address of an endpoint, and returns "/api/users". */
export function cleanPath(value: string, baseUrl: string): string {
  let path = value.trim();
  if (path.toLowerCase().startsWith(baseUrl.toLowerCase())) path = path.slice(baseUrl.length);
  path = path.split(/[?#]/)[0];
  return path.startsWith('/') ? path : `/${path}`;
}
