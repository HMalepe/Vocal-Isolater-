/**
 * Optional shared-password gate (HTTP Basic, any username). Off unless SITE_PASSWORD is set.
 * Not an account system: it exists so strangers can't spend your GPU credit on a public URL.
 */
export function isAuthorized(header: string | null, password: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let supplied = "";
  try {
    const decoded = atob(header.slice(6));
    supplied = decoded.slice(decoded.indexOf(":") + 1);
  } catch {
    return false;
  }
  return constantTimeEqual(supplied, password);
}

/** Compares in time independent of where the strings differ (length is not secret here). */
export function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
