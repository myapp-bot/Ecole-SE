/**
 * Resolves API URLs cleanly for web/PWA (relative `/api/*`) and bundled Capacitor APK
 * builds (where `VITE_API_BASE_URL` points to the hosted server).
 */
export function apiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';
  if (!path.startsWith('/')) return `${base}/${path}`;
  return `${base}${path}`;
}
