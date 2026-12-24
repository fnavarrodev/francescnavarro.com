// Who may connect: allowed Google accounts, and allowed places to send tokens.

/**
 * `allowList` is ALLOWED_EMAILS: `name@example.com` allows one account; `@example.com`
 * allows every account of that Google Workspace domain (Google's `hd` claim must match).
 */
export function allowed(allowList: string, email: string, hostedDomain?: string): boolean {
  const e = email.toLowerCase();
  return (allowList || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .some((entry) =>
      entry.startsWith('@') ? hostedDomain === entry.slice(1) && e.endsWith(entry) : entry === e
    );
}

/**
 * Where tokens may be sent: Claude (web, desktop, mobile) and Claude Code on your own
 * computer. A look-alike app registered by someone else is refused before any consent page.
 */
const ALLOWED_REDIRECT_HOSTS = ['claude.ai', 'claude.com'];
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export function redirectAllowed(uri: string): boolean {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.protocol === 'https:' && ALLOWED_REDIRECT_HOSTS.includes(u.hostname)) return true;
  return u.protocol === 'http:' && LOOPBACK_HOSTS.includes(u.hostname);
}
