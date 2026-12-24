# analytics-mcp

Your own MCP server that connects Claude to **Google Analytics 4** and **Google Search
Console**, read-only. It replaces the GA / Search Console part of Supermetrics.

It runs as a Cloudflare Worker (free plan is enough). You add its URL to Claude as a
custom connector, then sign in with Google, so the same connector works in claude.ai,
the desktop and mobile apps, and Claude Code.

## Tools

| Tool | What it does |
| --- | --- |
| `ga_list_properties` | GA4 accounts and properties you can read, with IDs |
| `ga_get_metadata` | Dimension and metric names for a property (custom ones included) |
| `ga_run_report` | Any GA4 report: dates, optional comparison period, dimensions, metrics, filters, sorting |
| `ga_run_realtime_report` | Active users in the last 30 minutes |
| `gsc_list_sites` | Search Console properties you can read |
| `gsc_search_analytics` | Clicks, impressions, CTR, position by query / page / country / device / date |
| `gsc_inspect_url` | Index status of one URL (indexed?, canonical, last crawl…) |
| `gsc_list_sitemaps` | Submitted sitemaps and their errors |

`property_id` and `site_url` can be left out when you have only one.

What it doesn't do (unlike Supermetrics): other sources (ads, social…), saved dashboards,
writing to Google Sheets, or anything that changes your Google data.

## How sign-in works

Claude ⇄ this Worker (OAuth 2.1, via `@cloudflare/workers-oauth-provider`) ⇄ Google
(OAuth with scopes `analytics.readonly` and `webmasters.readonly`). Only Google accounts
listed in `ALLOWED_EMAILS` are let in; anyone else gets "Not allowed". Google's tokens
are stored encrypted in Workers KV and refreshed automatically.

## Setup (once, ~20 minutes)

### 1. Cloudflare

1. Create a free account at dash.cloudflare.com. Under **Workers & Pages**, note your
   workers.dev subdomain. The server will live at
   `https://analytics-mcp.<your-subdomain>.workers.dev`.
2. Note your **Account ID** (Workers & Pages overview, right column).
3. **My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"** template.
   Copy the token.

### 2. Google Cloud

1. console.cloud.google.com → create a project (e.g. "Claude analytics").
2. **APIs & Services → Library**, enable: *Google Analytics Admin API*,
   *Google Analytics Data API*, *Google Search Console API*.
3. **Google Auth Platform → Branding / Audience** (the OAuth consent screen):
   - If your email is a Google Workspace account, choose **Internal**. Done.
   - Otherwise choose **External**, add yourself as a test user, then click
     **Publish app** ("In production"). Leave it unverified: you'll see a
     "Google hasn't verified this app" warning once, click *Advanced → Go to …*.
     **Don't leave it in "Testing"**: Google then expires the sign-in every 7 days.
4. **Clients → Create client → Web application**. Authorized redirect URI:
   `https://analytics-mcp.<your-subdomain>.workers.dev/callback`.
   Copy the Client ID and Client secret.

### 3. Deploy (GitHub Actions)

In this repository: **Settings → Secrets and variables → Actions → New repository
secret**, add:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | token from 1.3 |
| `CLOUDFLARE_ACCOUNT_ID` | account ID from 1.2 |
| `GOOGLE_CLIENT_ID` | from 2.4 |
| `GOOGLE_CLIENT_SECRET` | from 2.4 |
| `ANALYTICS_MCP_ALLOWED_EMAILS` | the Google account(s) that may connect, comma-separated |

Then **Actions → Analytics MCP deploy → Run workflow**. It also runs on every push to
`master` that changes this folder. The first run creates the KV namespace by itself.

Check it: `https://analytics-mcp.<your-subdomain>.workers.dev/` answers with one line of
text.

<details><summary>Or deploy from your computer</summary>

```bash
cd analytics-mcp && npm install
```

```bash
npx wrangler login
```

```bash
npx wrangler deploy
```

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
```

```bash
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

```bash
npx wrangler secret put ALLOWED_EMAILS
```

</details>

### 4. Claude

**Settings → Connectors → Add custom connector**:

- Name: `Google Analytics & Search Console`
- URL: `https://analytics-mcp.<your-subdomain>.workers.dev/mcp`

Click **Connect** → "Continue to Google" → sign in → allow. Then try:
*"Which pages got the most organic clicks last month, and how did their GA4 engagement
rate compare to the month before?"*

For Claude Code: `claude mcp add --transport http analytics https://analytics-mcp.<your-subdomain>.workers.dev/mcp`

## Notes

- Search Console data lags 2–3 days; `gsc_search_analytics` ends 3 days ago by default.
- Google API quotas are generous for one person (GA4: ~200k tokens/day per property).
- To cut access: remove the connector in Claude, and/or revoke the app at
  myaccount.google.com/permissions.
- Local run: create `.dev.vars` with the three secrets and `npm run dev`
  (add `http://localhost:8787/callback` as a redirect URI in Google too).
