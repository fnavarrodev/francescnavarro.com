// The MCP tools: Google Analytics 4 (Admin + Data API) and Google Search Console.
// Results are returned as compact tab-separated tables to keep Claude's context small.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { googleApi } from './google';

const GA_ADMIN = 'https://analyticsadmin.googleapis.com/v1beta';
const GA_DATA = 'https://analyticsdata.googleapis.com/v1beta';
const GSC = 'https://www.googleapis.com/webmasters/v3';
const GSC_INSPECT = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';

type Text = { content: { type: 'text'; text: string }[]; isError?: boolean };
const ok = (text: string): Text => ({ content: [{ type: 'text', text }] });
const fail = (e: unknown): Text => ({
  content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }],
  isError: true,
});

/** Tab-separated table, header first. Tabs/newlines inside cells become spaces. */
function table(header: string[], rows: (string | number)[][]): string {
  const clean = (v: string | number) => String(v).replace(/[\t\r\n]+/g, ' ');
  return [header, ...rows].map((r) => r.map(clean).join('\t')).join('\n');
}

const today = () => new Date().toISOString().slice(0, 10);

/** today | yesterday | NdaysAgo | YYYY-MM-DD  ->  YYYY-MM-DD (UTC). */
export function resolveDate(s: string): string {
  const v = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date();
  if (v === 'today') return d.toISOString().slice(0, 10);
  if (v === 'yesterday') return new Date(d.getTime() - 864e5).toISOString().slice(0, 10);
  const m = /^(\d+)daysAgo$/.exec(v);
  if (m) return new Date(d.getTime() - Number(m[1]) * 864e5).toISOString().slice(0, 10);
  throw new Error(`Bad date "${s}": use YYYY-MM-DD, today, yesterday or NdaysAgo`);
}

const propertyPath = (id: string) => (id.startsWith('properties/') ? id : `properties/${id.trim()}`);

const dateDesc = 'YYYY-MM-DD, or today / yesterday / NdaysAgo (e.g. 28daysAgo)';

// ---------- GA4 filters ----------

const gaFilter = z.object({
  field: z.string().describe('Dimension or metric API name, e.g. pagePath, sessionDefaultChannelGroup, sessions'),
  op: z
    .enum([
      'equals',
      'not_equals',
      'contains',
      'not_contains',
      'begins_with',
      'ends_with',
      'regex',
      'not_regex',
      'in_list',
      'gt',
      'gte',
      'lt',
      'lte',
    ])
    .describe('gt/gte/lt/lte are for metrics; the rest for dimensions'),
  value: z.string().describe('Value; for in_list, comma-separated values'),
});
type GaFilter = z.infer<typeof gaFilter>;

function gaFilterExpr(f: GaFilter): unknown {
  const neg = (e: unknown) => ({ notExpression: e });
  const str = (matchType: string) => ({
    filter: { fieldName: f.field, stringFilter: { matchType, value: f.value, caseSensitive: false } },
  });
  const num = (operation: string) => ({
    filter: { fieldName: f.field, numericFilter: { operation, value: { doubleValue: Number(f.value) } } },
  });
  switch (f.op) {
    case 'equals': return str('EXACT');
    case 'not_equals': return neg(str('EXACT'));
    case 'contains': return str('CONTAINS');
    case 'not_contains': return neg(str('CONTAINS'));
    case 'begins_with': return str('BEGINS_WITH');
    case 'ends_with': return str('ENDS_WITH');
    case 'regex': return str('FULL_REGEXP');
    case 'not_regex': return neg(str('FULL_REGEXP'));
    case 'in_list':
      return { filter: { fieldName: f.field, inListFilter: { values: f.value.split(',').map((s) => s.trim()) } } };
    case 'gt': return num('GREATER_THAN');
    case 'gte': return num('GREATER_THAN_OR_EQUAL');
    case 'lt': return num('LESS_THAN');
    case 'lte': return num('LESS_THAN_OR_EQUAL');
  }
}

const andGroup = (exprs: unknown[]) => (exprs.length === 1 ? exprs[0] : { andGroup: { expressions: exprs } });

interface GaReport {
  dimensionHeaders?: { name: string }[];
  metricHeaders?: { name: string }[];
  rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
  totals?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
  rowCount?: number;
  metadata?: { currencyCode?: string; timeZone?: string; samplingMetadatas?: unknown[]; dataLossFromOtherRow?: boolean };
}

function formatGaReport(r: GaReport, note = ''): string {
  const dh = (r.dimensionHeaders ?? []).map((h) => h.name);
  const mh = (r.metricHeaders ?? []).map((h) => h.name);
  const fmt = (v: string) => {
    const n = Number(v);
    return v !== '' && Number.isFinite(n) && !Number.isInteger(n) ? String(Math.round(n * 1000) / 1000) : v;
  };
  const rows = (r.rows ?? []).map((row) => [
    ...(row.dimensionValues ?? []).map((v) => v.value),
    ...(row.metricValues ?? []).map((v) => fmt(v.value)),
  ]);
  const out = [table([...dh, ...mh], rows)];
  const t = r.totals?.[0];
  if (t?.metricValues?.length) {
    out.push('', 'TOTALS\t' + mh.map((m, i) => `${m}=${fmt(t.metricValues![i]?.value ?? '')}`).join('\t'));
  }
  const meta: string[] = [`rows returned: ${rows.length} of ${r.rowCount ?? rows.length}`];
  if (r.metadata?.currencyCode) meta.push(`currency: ${r.metadata.currencyCode}`);
  if (r.metadata?.timeZone) meta.push(`property time zone: ${r.metadata.timeZone}`);
  if (r.metadata?.samplingMetadatas?.length) meta.push('SAMPLED data');
  if (r.metadata?.dataLossFromOtherRow) meta.push('some rows grouped into "(other)"');
  if (note) meta.push(note);
  out.push('', meta.join(' | '));
  return out.join('\n');
}

// ---------- registration ----------

export function registerTools(server: McpServer, getToken: () => Promise<string>, email: string): void {
  const ro = { readOnlyHint: true, openWorldHint: true } as const;

  // Cached per request: lets tools default to the only property / site.
  let gaProps: { id: string; name: string; account: string }[] | undefined;
  async function listGaProperties() {
    if (gaProps) return gaProps;
    const token = await getToken();
    const out: { id: string; name: string; account: string }[] = [];
    let pageToken = '';
    do {
      const r = await googleApi<{
        accountSummaries?: { displayName: string; propertySummaries?: { property: string; displayName: string }[] }[];
        nextPageToken?: string;
      }>(token, `${GA_ADMIN}/accountSummaries?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ''}`);
      for (const a of r.accountSummaries ?? [])
        for (const p of a.propertySummaries ?? [])
          out.push({ id: p.property.replace('properties/', ''), name: p.displayName, account: a.displayName });
      pageToken = r.nextPageToken ?? '';
    } while (pageToken);
    return (gaProps = out);
  }
  async function pickProperty(id?: string) {
    if (id) return propertyPath(id);
    const all = await listGaProperties();
    if (all.length === 1) return propertyPath(all[0].id);
    throw new Error(
      `property_id is required (${all.length} properties): ` + all.map((p) => `${p.id} (${p.name})`).join(', ')
    );
  }

  let gscSites: { siteUrl: string; permissionLevel: string }[] | undefined;
  async function listSites() {
    if (gscSites) return gscSites;
    const r = await googleApi<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>(
      await getToken(),
      `${GSC}/sites`
    );
    return (gscSites = (r.siteEntry ?? []).filter((s) => s.permissionLevel !== 'siteUnverifiedUser'));
  }
  async function pickSite(site?: string) {
    if (site) return site;
    const all = await listSites();
    if (all.length === 1) return all[0].siteUrl;
    throw new Error(`site_url is required (${all.length} sites): ` + all.map((s) => s.siteUrl).join(', '));
  }

  // ----- Google Analytics -----

  server.registerTool(
    'ga_list_properties',
    {
      title: 'List Google Analytics properties',
      description:
        'Lists the GA4 accounts and properties the signed-in Google account can read, with property IDs. Also returns today\'s date (UTC).',
      inputSchema: {},
      annotations: ro,
    },
    async () => {
      try {
        const p = await listGaProperties();
        return ok(
          `Signed in as ${email}. Today (UTC): ${today()}\n\n` +
            table(['property_id', 'property', 'account'], p.map((x) => [x.id, x.name, x.account]))
        );
      } catch (e) {
        return fail(e);
      }
    }
  );

  server.registerTool(
    'ga_get_metadata',
    {
      title: 'GA4 dimensions and metrics',
      description:
        'Lists the dimension and metric API names available for a GA4 property, including its custom definitions. Use a search term to keep the list short.',
      inputSchema: {
        property_id: z.string().optional().describe('GA4 property ID (number). Optional if there is only one'),
        search: z.string().optional().describe('Only names/descriptions containing this text (case-insensitive)'),
        kind: z.enum(['dimensions', 'metrics', 'both']).default('both'),
      },
      annotations: ro,
    },
    async ({ property_id, search, kind }) => {
      try {
        const prop = await pickProperty(property_id);
        const r = await googleApi<{
          dimensions?: { apiName: string; uiName: string; category?: string; customDefinition?: boolean }[];
          metrics?: { apiName: string; uiName: string; category?: string; type?: string; customDefinition?: boolean }[];
        }>(await getToken(), `${GA_DATA}/${prop}/metadata`);
        const q = search?.toLowerCase();
        const match = (x: { apiName: string; uiName: string; category?: string }) =>
          !q || `${x.apiName} ${x.uiName} ${x.category ?? ''}`.toLowerCase().includes(q);
        const out: string[] = [];
        if (kind !== 'metrics') {
          const d = (r.dimensions ?? []).filter(match);
          out.push(`DIMENSIONS (${d.length})`, table(['apiName', 'uiName', 'category'], d.map((x) => [x.apiName, x.uiName, (x.customDefinition ? 'custom ' : '') + (x.category ?? '')])));
        }
        if (kind !== 'dimensions') {
          const m = (r.metrics ?? []).filter(match);
          out.push('', `METRICS (${m.length})`, table(['apiName', 'uiName', 'type', 'category'], m.map((x) => [x.apiName, x.uiName, x.type ?? '', (x.customDefinition ? 'custom ' : '') + (x.category ?? '')])));
        }
        return ok(out.join('\n'));
      } catch (e) {
        return fail(e);
      }
    }
  );

  server.registerTool(
    'ga_run_report',
    {
      title: 'Google Analytics report',
      description:
        'Runs a GA4 Data API report. Common dimensions: date, pagePath, landingPage, sessionDefaultChannelGroup, sessionSourceMedium, country, city, deviceCategory, eventName. Common metrics: activeUsers, newUsers, sessions, engagedSessions, engagementRate, averageSessionDuration, screenPageViews, eventCount, keyEvents, bounceRate. Use ga_get_metadata for others. Pass compare_start_date/compare_end_date to add a second period (adds a dateRange dimension).',
      inputSchema: {
        property_id: z.string().optional().describe('GA4 property ID (number). Optional if there is only one'),
        start_date: z.string().default('28daysAgo').describe(dateDesc),
        end_date: z.string().default('yesterday').describe(dateDesc),
        compare_start_date: z.string().optional().describe('Optional comparison period start'),
        compare_end_date: z.string().optional().describe('Optional comparison period end'),
        dimensions: z.array(z.string()).max(9).default([]),
        metrics: z.array(z.string()).min(1).max(10),
        filters: z.array(gaFilter).optional().describe('All must match (AND). Dimension and metric filters may be mixed'),
        order_by: z.string().optional().describe('Dimension or metric to sort by; defaults to the first metric'),
        ascending: z.boolean().default(false),
        limit: z.number().int().min(1).max(10000).default(100),
        offset: z.number().int().min(0).default(0),
      },
      annotations: ro,
    },
    async (a) => {
      try {
        const prop = await pickProperty(a.property_id);
        const dateRanges = [{ startDate: a.start_date, endDate: a.end_date, name: 'current' }];
        if (a.compare_start_date && a.compare_end_date)
          dateRanges.push({ startDate: a.compare_start_date, endDate: a.compare_end_date, name: 'previous' });
        const metricSet = new Set(a.metrics);
        const dimF = (a.filters ?? []).filter((f) => !metricSet.has(f.field)).map(gaFilterExpr);
        const metF = (a.filters ?? []).filter((f) => metricSet.has(f.field)).map(gaFilterExpr);
        const orderField = a.order_by ?? a.metrics[0];
        const body: Record<string, unknown> = {
          dateRanges,
          dimensions: a.dimensions.map((name) => ({ name })),
          metrics: a.metrics.map((name) => ({ name })),
          limit: a.limit,
          offset: a.offset,
          metricAggregations: ['TOTAL'],
          orderBys: [
            metricSet.has(orderField)
              ? { metric: { metricName: orderField }, desc: !a.ascending }
              : { dimension: { dimensionName: orderField }, desc: !a.ascending },
          ],
        };
        if (dimF.length) body.dimensionFilter = andGroup(dimF);
        if (metF.length) body.metricFilter = andGroup(metF);
        const r = await googleApi<GaReport>(await getToken(), `${GA_DATA}/${prop}:runReport`, { body });
        return ok(formatGaReport(r));
      } catch (e) {
        return fail(e);
      }
    }
  );

  server.registerTool(
    'ga_run_realtime_report',
    {
      title: 'Google Analytics realtime',
      description:
        'Users active in the last 30 minutes (or fewer). Realtime dimensions include country, city, deviceCategory, unifiedScreenName (page title), eventName, minutesAgo; metrics: activeUsers, eventCount, screenPageViews, keyEvents.',
      inputSchema: {
        property_id: z.string().optional(),
        dimensions: z.array(z.string()).max(4).default([]),
        metrics: z.array(z.string()).min(1).max(5).default(['activeUsers']),
        minutes: z.number().int().min(1).max(30).default(30),
        limit: z.number().int().min(1).max(1000).default(50),
      },
      annotations: ro,
    },
    async (a) => {
      try {
        const prop = await pickProperty(a.property_id);
        const r = await googleApi<GaReport>(await getToken(), `${GA_DATA}/${prop}:runRealtimeReport`, {
          body: {
            dimensions: a.dimensions.map((name) => ({ name })),
            metrics: a.metrics.map((name) => ({ name })),
            minuteRanges: [{ startMinutesAgo: a.minutes - 1, endMinutesAgo: 0 }],
            limit: a.limit,
            metricAggregations: ['TOTAL'],
          },
        });
        return ok(formatGaReport(r, `last ${a.minutes} minutes`));
      } catch (e) {
        return fail(e);
      }
    }
  );

  // ----- Search Console -----

  server.registerTool(
    'gsc_list_sites',
    {
      title: 'List Search Console sites',
      description:
        'Lists the Search Console properties the signed-in account can read (URL-prefix like https://example.com/ or domain properties like sc-domain:example.com). Also returns today\'s date (UTC).',
      inputSchema: {},
      annotations: ro,
    },
    async () => {
      try {
        const s = await listSites();
        return ok(
          `Signed in as ${email}. Today (UTC): ${today()}. Search Console data usually lags 2-3 days.\n\n` +
            table(['site_url', 'permission'], s.map((x) => [x.siteUrl, x.permissionLevel]))
        );
      } catch (e) {
        return fail(e);
      }
    }
  );

  server.registerTool(
    'gsc_search_analytics',
    {
      title: 'Search Console performance',
      description:
        'Clicks, impressions, CTR and average position from Google Search, grouped by any of: query, page, country, device, date, searchAppearance. Countries are ISO 3166-1 alpha-3 lowercase (esp, gbr, usa). Data lags ~2-3 days; "all" data_state includes fresher partial data.',
      inputSchema: {
        site_url: z.string().optional().describe('Exactly as listed by gsc_list_sites. Optional if there is only one'),
        start_date: z.string().default('28daysAgo').describe(dateDesc),
        end_date: z.string().default('3daysAgo').describe(dateDesc),
        dimensions: z
          .array(z.enum(['query', 'page', 'country', 'device', 'date', 'searchAppearance', 'hour']))
          .max(5)
          .default(['query']),
        search_type: z.enum(['web', 'image', 'video', 'news', 'discover', 'googleNews']).default('web'),
        filters: z
          .array(
            z.object({
              dimension: z.enum(['query', 'page', 'country', 'device', 'searchAppearance']),
              operator: z
                .enum(['equals', 'notEquals', 'contains', 'notContains', 'includingRegex', 'excludingRegex'])
                .default('contains'),
              expression: z.string(),
            })
          )
          .optional()
          .describe('All must match (AND). Regex is RE2 syntax'),
        row_limit: z.number().int().min(1).max(25000).default(100),
        start_row: z.number().int().min(0).default(0),
        data_state: z.enum(['final', 'all', 'hourly_all']).default('final'),
        aggregation_type: z.enum(['auto', 'byPage', 'byProperty']).default('auto'),
      },
      annotations: ro,
    },
    async (a) => {
      try {
        const site = await pickSite(a.site_url);
        const body: Record<string, unknown> = {
          startDate: resolveDate(a.start_date),
          endDate: resolveDate(a.end_date),
          dimensions: a.dimensions,
          type: a.search_type,
          rowLimit: a.row_limit,
          startRow: a.start_row,
          dataState: a.data_state,
          aggregationType: a.aggregation_type,
        };
        if (a.filters?.length) body.dimensionFilterGroups = [{ groupType: 'and', filters: a.filters }];
        const r = await googleApi<{
          // Discover and Google News report no position (and may omit others).
          rows?: { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }[];
          responseAggregationType?: string;
        }>(await getToken(), `${GSC}/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { body });
        const rows = (r.rows ?? []).map((x) => [
          ...(x.keys ?? []),
          x.clicks ?? 0,
          x.impressions ?? 0,
          x.ctr == null ? '' : (x.ctr * 100).toFixed(2) + '%',
          x.position == null ? '' : x.position.toFixed(1),
        ]);
        const sum = (r.rows ?? []).reduce((s, x) => [s[0] + (x.clicks ?? 0), s[1] + (x.impressions ?? 0)], [0, 0]);
        return ok(
          table([...a.dimensions, 'clicks', 'impressions', 'ctr', 'position'], rows) +
            `\n\nrows: ${rows.length}${rows.length === a.row_limit ? ' (limit reached: raise row_limit or use start_row)' : ''}` +
            ` | sum of these rows: clicks=${sum[0]} impressions=${sum[1]}` +
            ` | ${body.startDate} to ${body.endDate} | ${site} | aggregation: ${r.responseAggregationType ?? a.aggregation_type}`
        );
      } catch (e) {
        return fail(e);
      }
    }
  );

  server.registerTool(
    'gsc_inspect_url',
    {
      title: 'Inspect a URL in Search Console',
      description:
        'Google index status of one URL: whether it is indexed, coverage state, last crawl, canonical chosen by Google, robots/fetch state, mobile usability and rich results.',
      inputSchema: {
        url: z.string().describe('Full URL to inspect; must belong to site_url'),
        site_url: z.string().optional(),
        language_code: z.string().default('en-US'),
      },
      annotations: ro,
    },
    async (a) => {
      try {
        const site = await pickSite(a.site_url);
        const r = await googleApi<{ inspectionResult?: Record<string, unknown> }>(await getToken(), GSC_INSPECT, {
          body: { inspectionUrl: a.url, siteUrl: site, languageCode: a.language_code },
        });
        return ok(JSON.stringify(r.inspectionResult ?? r, null, 1));
      } catch (e) {
        return fail(e);
      }
    }
  );

  server.registerTool(
    'gsc_list_sitemaps',
    {
      title: 'Search Console sitemaps',
      description: 'Sitemaps submitted for a site, with last download, errors, warnings and URL counts.',
      inputSchema: { site_url: z.string().optional() },
      annotations: ro,
    },
    async (a) => {
      try {
        const site = await pickSite(a.site_url);
        const r = await googleApi<{
          sitemap?: {
            path: string;
            lastSubmitted?: string;
            lastDownloaded?: string;
            isPending?: boolean;
            errors?: string;
            warnings?: string;
            contents?: { type: string; submitted?: string; indexed?: string }[];
          }[];
        }>(await getToken(), `${GSC}/sites/${encodeURIComponent(site)}/sitemaps`);
        return ok(
          table(
            ['path', 'last_submitted', 'last_downloaded', 'pending', 'errors', 'warnings', 'contents'],
            (r.sitemap ?? []).map((s) => [
              s.path,
              s.lastSubmitted ?? '',
              s.lastDownloaded ?? '',
              String(s.isPending ?? false),
              s.errors ?? '0',
              s.warnings ?? '0',
              (s.contents ?? []).map((c) => `${c.type}:${c.submitted ?? '?'} submitted`).join('; '),
            ])
          )
        );
      } catch (e) {
        return fail(e);
      }
    }
  );
}
