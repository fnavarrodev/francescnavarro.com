// Remote MCP server for Claude: Google Analytics 4 + Google Search Console, read-only.
//
// Claude (claude.ai, Desktop, mobile, Claude Code) connects to https://<worker>/mcp as a
// custom connector. The OAuth library makes this Worker an OAuth 2.1 server for Claude;
// its /authorize page shows a consent page, then sends you to Google to sign in.
//
// Safety: only Claude's own sign-in addresses are accepted (ALLOWED_REDIRECT_HOSTS), only
// Google accounts matching ALLOWED_EMAILS get in, and every route is rate limited.

import OAuthProvider, {
  AuthorizationError,
  CimdFetchError,
  OAuthError,
  authorizationErrorRedirect,
  type ConsentDescription,
  type OAuthHelpers,
} from '@cloudflare/workers-oauth-provider';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {
  GoogleRefreshError,
  exchangeCode,
  googleAuthorizeUrl,
  refreshGoogleToken,
  s256,
  type Props,
} from './google';
import { registerTools } from './tools';
import { allowed, redirectAllowed } from './access';

export interface Env {
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /**
   * Comma-separated. `name@example.com` allows one account; `@example.com` allows every
   * account of that Google Workspace domain (checked with Google's `hd` claim, so a
   * personal Google account that merely uses such an address is refused). Empty = nobody.
   */
  ALLOWED_EMAILS: string;
  /** Per IP: /authorize, /callback, /register. */
  AUTH_LIMITER: RateLimit;
  /** All IPs together: /register, which writes to KV. */
  REGISTER_LIMITER: RateLimit;
  /** Per IP: /token and /mcp. */
  API_LIMITER: RateLimit;
  /** Optional: public origin, e.g. https://analytics-mcp.example.workers.dev */
  PUBLIC_URL?: string;
}

const escape = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, body: string, status = 200, headers = new Headers()): Response {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem;color:#222}
button{font:inherit;padding:.5rem 1.2rem;margin-right:.5rem;border-radius:6px;border:1px solid #888;cursor:pointer}
button[value=approve]{background:#1a73e8;color:#fff;border-color:#1a73e8}.warn{color:#b00}</style>
<h1>${escape(title)}</h1>${body}</html>`,
    { status, headers }
  );
}

function consentPage(d: ConsentDescription, handle: string, headers: Headers): Response {
  const origin = d.clientDomain
    ? `Published by <strong>${escape(d.clientDomain)}</strong>.`
    : 'This app registered itself; its name is not verified.';
  return page(
    `Connect ${d.clientName} to Google Analytics & Search Console?`,
    `<p>${origin} Access will be sent to <strong>${escape(d.redirectHost)}</strong>.</p>
${d.redirectIsLoopback ? '<p class="warn"><strong>This sends access to an app on your computer.</strong> Continue only if you just started connecting from it.</p>' : ''}
<p>Next you will sign in with Google and allow <strong>read-only</strong> access to Analytics and Search Console.</p>
<form method="post"><input type="hidden" name="handle" value="${escape(handle)}">
<p><button name="decision" value="approve">Continue to Google</button><button name="decision" value="deny">Cancel</button></p></form>`,
    200,
    headers
  );
}

// ---------- /authorize, /callback ----------

const authHandler: ExportedHandler<Env> = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const oauth = env.OAUTH_PROVIDER;
    const callback = `${url.origin}/callback`;
    try {
      if (url.pathname === '/authorize' && req.method === 'GET') {
        const request = await oauth.parseAuthRequest(req);
        if (!redirectAllowed(request.redirectUri)) {
          return page(
            'App not allowed',
            `<p>This server only connects to Claude. The app asking for access would send it to <strong>${escape(request.redirectUri)}</strong>.</p>`,
            403
          );
        }
        const details = await oauth.describeConsent(request);
        const consent = await oauth.beginConsent(request);
        return consentPage(details, consent.handle, consent.headers);
      }

      if (url.pathname === '/authorize' && req.method === 'POST') {
        const form = await req.formData();
        const handle = String(form.get('handle'));
        if (form.get('decision') !== 'approve') {
          const denied = await oauth.denyConsent(req, handle);
          return new Response(null, { status: 302, headers: denied.headers });
        }
        const approved = await oauth.approveConsent(req, handle);
        const verifier = crypto.randomUUID() + crypto.randomUUID();
        const { state, headers } = await oauth.beginUpstream(approved.request, {
          data: { verifier },
          headers: approved.headers,
        });
        headers.set(
          'Location',
          googleAuthorizeUrl({
            clientId: env.GOOGLE_CLIENT_ID,
            redirectUri: callback,
            state,
            codeChallenge: await s256(verifier),
          })
        );
        return new Response(null, { status: 302, headers });
      }

      if (url.pathname === '/callback') {
        const { request: original, data, headers } = await oauth.finishUpstream<{ verifier: string }>(req);
        const code = url.searchParams.get('code');
        if (url.searchParams.get('error') || !code) {
          headers.set('Location', authorizationErrorRedirect(original, 'access_denied'));
          return new Response(null, { status: 302, headers });
        }
        const g = await exchangeCode({
          code,
          verifier: data.verifier,
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          redirectUri: callback,
        });
        if (!g.emailVerified || !allowed(env.ALLOWED_EMAILS, g.email, g.hostedDomain)) {
          return page(
            'Not allowed',
            `<p>The Google account <strong>${escape(g.email || 'unknown')}</strong> is not allowed to use this server.</p>
<p>Add it to <code>ALLOWED_EMAILS</code> in the Worker settings, or sign in with another account.</p>`,
            403,
            headers
          );
        }
        const props: Props = {
          email: g.email,
          googleAccessToken: g.accessToken,
          googleRefreshToken: g.refreshToken,
          googleExpiresAt: g.expiresAt,
        };
        const { redirectTo } = await oauth.completeAuthorization({
          request: original,
          userId: g.email,
          metadata: { label: g.email },
          scope: original.scope,
          props,
        });
        headers.set('Location', redirectTo);
        return new Response(null, { status: 302, headers });
      }

      if (url.pathname === '/') {
        return new Response(
          'Google Analytics + Search Console MCP server. Add <origin>/mcp to Claude as a custom connector.\n',
          { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }
      return new Response('Not found', { status: 404 });
    } catch (error) {
      if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
      if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
        const msg = error instanceof AuthorizationError ? error.description : 'This app could not be verified.';
        return page('Could not connect', `<p>${escape(msg ?? 'Error')}</p><p>Start connecting again from Claude.</p>`, 400);
      }
      if (error instanceof Error && error.message.startsWith('Google sign-in failed')) {
        return page('Could not connect', `<p>${escape(error.message)}</p>`, 400);
      }
      throw error;
    }
  },
};

// ---------- /mcp ----------

// Fresh Google tokens per user within this isolate, used when a token's copy is stale.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

const mcpHandler = {
  async fetch(req: Request, env: Env, ctx: ExecutionContext & { props: Props }): Promise<Response> {
    const props = ctx.props;

    const getToken = async (): Promise<string> => {
      const soon = Date.now() + 60_000;
      if (props.googleExpiresAt > soon) return props.googleAccessToken;
      const cached = tokenCache.get(props.email);
      if (cached && cached.expiresAt > soon) return cached.token;
      if (!props.googleRefreshToken) throw new Error('Google access expired: reconnect the connector in Claude.');
      const r = await refreshGoogleToken(props.googleRefreshToken, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET);
      tokenCache.set(props.email, { token: r.accessToken, expiresAt: r.expiresAt });
      return r.accessToken;
    };

    const server = new McpServer(
      { name: 'google-analytics-search-console', version: '1.0.0' },
      {
        instructions:
          'Read-only Google Analytics 4 and Google Search Console data. Start with ga_list_properties or gsc_list_sites to find IDs; property_id/site_url can be omitted when there is only one. Report only numbers returned by the tools.',
      }
    );
    registerTools(server, getToken, props.email);

    // Stateless: a new server and transport per request, plain JSON responses.
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    return transport.handleRequest(req);
  },
};

// ---------- provider ----------

let provider: OAuthProvider<Env> | undefined;

function getProvider(origin: string): OAuthProvider<Env> {
  return (provider ??= new OAuthProvider<Env>({
    apiRoute: '/mcp',
    apiHandler: mcpHandler as unknown as ExportedHandler<Env> & Pick<Required<ExportedHandler<Env>>, 'fetch'>,
    defaultHandler: authHandler,
    authorizeEndpoint: '/authorize',
    tokenEndpoint: '/token',
    clientRegistrationEndpoint: '/register',
    clientIdMetadataDocumentEnabled: true,
    // Refuse registrations that would send tokens anywhere but Claude (also saves KV writes).
    clientRegistrationCallback: ({ clientMetadata }) => {
      const uris = clientMetadata.redirect_uris;
      if (!Array.isArray(uris) || !uris.length || !uris.every((u) => typeof u === 'string' && redirectAllowed(u))) {
        return { code: 'invalid_redirect_uri', description: 'This server only accepts Claude as a client', status: 400 };
      }
    },
    scopesSupported: ['analytics', 'offline_access'],
    requiredScopes: ['analytics'],
    resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
    // Refresh Google's token whenever Claude refreshes its own, and keep Claude's
    // access token no longer-lived than Google's.
    tokenExchangeCallback: async ({ grantType, props, env }) => {
      const p = props as Props;
      if (grantType === 'authorization_code') {
        return { accessTokenTTL: Math.max(60, Math.floor((p.googleExpiresAt - Date.now()) / 1000) - 60) };
      }
      if (grantType !== 'refresh_token') return;
      if (!p.googleRefreshToken) throw new OAuthError('invalid_grant', { description: 'No Google refresh token' });
      try {
        const r = await refreshGoogleToken(p.googleRefreshToken, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET);
        const next: Props = {
          ...p,
          googleAccessToken: r.accessToken,
          googleRefreshToken: r.refreshToken ?? p.googleRefreshToken,
          googleExpiresAt: r.expiresAt,
        };
        return {
          accessTokenProps: next,
          newProps: next,
          accessTokenTTL: Math.max(60, Math.floor((r.expiresAt - Date.now()) / 1000) - 60),
        };
      } catch (e) {
        if (e instanceof GoogleRefreshError && e.revoked) {
          throw new OAuthError('invalid_grant', { description: 'Google access was revoked' });
        }
        throw new OAuthError('temporarily_unavailable', { description: 'Google is unavailable', statusCode: 503 });
      }
    },
  }));
}

/** 429 if the caller is over its limit, else undefined. */
async function rateLimit(req: Request, env: Env): Promise<Response | undefined> {
  const path = new URL(req.url).pathname;
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  const checks: [RateLimit, string][] = [];
  if (path === '/authorize' || path === '/callback' || path === '/register') checks.push([env.AUTH_LIMITER, ip]);
  if (path === '/register') checks.push([env.REGISTER_LIMITER, 'all']);
  if (path === '/token' || path.startsWith('/mcp')) checks.push([env.API_LIMITER, ip]);
  for (const [limiter, key] of checks) {
    if (!limiter) continue; // binding missing (e.g. an old local config): don't lock yourself out
    const { success } = await limiter.limit({ key });
    if (!success) {
      return new Response('Too many requests, try again in a minute.\n', {
        status: 429,
        headers: { 'Retry-After': '60', 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const limited = await rateLimit(req, env);
    if (limited) return limited;
    const origin = (env.PUBLIC_URL || new URL(req.url).origin).replace(/\/$/, '');
    return getProvider(origin).fetch(req, env, ctx);
  },
} satisfies ExportedHandler<Env>;
