// Google sign-in (OAuth 2.0 + PKCE) and small helpers to call Google APIs.

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/analytics.readonly',
  'https://www.googleapis.com/auth/webmasters.readonly',
];

/** What each MCP token carries (encrypted at rest by the OAuth library). */
export interface Props {
  email: string;
  googleAccessToken: string;
  googleRefreshToken?: string;
  /** Epoch milliseconds. */
  googleExpiresAt: number;
  [key: string]: unknown;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  id_token?: string;
  error?: string;
  error_description?: string;
}

export function googleAuthorizeUrl(opts: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', opts.clientId);
  u.searchParams.set('redirect_uri', opts.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', GOOGLE_SCOPES.join(' '));
  u.searchParams.set('state', opts.state);
  u.searchParams.set('code_challenge', opts.codeChallenge);
  u.searchParams.set('code_challenge_method', 'S256');
  // offline + consent: Google returns a refresh token, so the connection survives
  // beyond the 1-hour access token.
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'true');
  return u.toString();
}

export async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function tokenRequest(body: Record<string, string>): Promise<GoogleTokenResponse> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  const json = (await res.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!res.ok && !json.error) json.error = `http_${res.status}`;
  return json;
}

export async function exchangeCode(opts: {
  code: string;
  verifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{
  email: string;
  emailVerified: boolean;
  /** Google Workspace domain that manages the account (`hd` claim); absent for gmail.com. */
  hostedDomain?: string;
  accessToken: string; refreshToken?: string; expiresAt: number }> {
  const t = await tokenRequest({
    grant_type: 'authorization_code',
    code: opts.code,
    code_verifier: opts.verifier,
    client_id: opts.clientId,
    client_secret: opts.clientSecret,
    redirect_uri: opts.redirectUri,
  });
  if (t.error || !t.access_token || !t.id_token) {
    throw new Error(`Google sign-in failed: ${t.error_description || t.error || 'no token'}`);
  }
  // The ID token came straight from Google's token endpoint over TLS, so its claims
  // can be read without checking the signature (OpenID Connect Core 3.1.3.7).
  const payload = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(t.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    )
  ) as { email?: string; email_verified?: boolean; hd?: string };
  return {
    email: (payload.email || '').toLowerCase(),
    emailVerified: payload.email_verified === true,
    hostedDomain: payload.hd?.toLowerCase(),
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000,
  };
}

export class GoogleRefreshError extends Error {
  constructor(
    message: string,
    readonly revoked: boolean
  ) {
    super(message);
  }
}

export async function refreshGoogleToken(
  refreshToken: string,
  clientId: string,
  clientSecret: string
): Promise<{ accessToken: string; refreshToken?: string; expiresAt: number }> {
  const t = await tokenRequest({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });
  if (t.error || !t.access_token) {
    throw new GoogleRefreshError(
      `Google refresh failed: ${t.error_description || t.error}`,
      t.error === 'invalid_grant' || t.error === 'unauthorized_client'
    );
  }
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000,
  };
}

/** Calls a Google REST API and returns its JSON, or throws with Google's message. */
export async function googleApi<T = unknown>(
  token: string,
  url: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let json: unknown = undefined;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const msg = (json as { error?: { message?: string } } | undefined)?.error?.message || text.slice(0, 500);
    throw new Error(`Google API ${res.status}: ${msg}`);
  }
  return json as T;
}
