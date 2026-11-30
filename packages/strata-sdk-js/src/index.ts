import type {
  AtsJobsParams,
  BodyAskResponse,
  BodyClientOptions,
  BodyMcpToolName,
  CollectiblesPricingParams,
  CorporateRegistryParams,
  CourtForeclosuresParams,
  CyberAdvisoriesParams,
  DomainPostureParams,
  FetchLike,
  GolfStrategyParams,
  McpToolDefinition,
  MedicalFacilitiesParams,
  PatentFilingsParams,
  ProcurementTendersParams,
  RegulatoryRecallsParams,
  ScientificLiteratureParams,
  SearchTrendsParams,
  SecuritiesFilingsParams,
  SeismicHazardsParams,
  SseEventFrame,
  StrataAskResponse,
  StrataCanonicalToolName,
  StrataClientOptions,
  StrataProbeResponse,
  StrataStreamId,
  StrataStreamResponse,
  WholesaleMarketsParams,
} from './types';

export * from './types';

/** Default SDK User-Agent sent on every HTTP call so edge bot filters never block requests. */
export const DEFAULT_STRATA_USER_AGENT = 'andq-strata-sdk-js/1.0.0';

/** Canonical production origin for STRATA (`https://strata.andque.com`). */
export const DEFAULT_STRATA_BASE_URL = 'https://strata.andque.com';

/** Canonical production origin for BODY (`https://body.andque.com`). */
export const DEFAULT_BODY_BASE_URL = 'https://body.andque.com';

/**
 * Structured HTTP / JSON-RPC error thrown by {@link StrataClient} and {@link BodyClient}.
 * Preserves HTTP 402 `PAYMENT-REQUIRED` and HTTP 401 `X-Strata-Checkout-Url` headers for agentic payment flows.
 */
export class StrataApiError extends Error {
  readonly status: number;
  readonly url: string;
  readonly paymentRequiredHeader: string | null;
  readonly checkoutUrl: string | null;
  readonly freeProbeUrl: string | null;
  readonly body: unknown;

  constructor(opts: {
    message: string;
    status: number;
    url: string;
    paymentRequiredHeader?: string | null;
    checkoutUrl?: string | null;
    freeProbeUrl?: string | null;
    body?: unknown;
  }) {
    super(opts.message);
    this.name = 'StrataApiError';
    this.status = opts.status;
    this.url = opts.url;
    this.paymentRequiredHeader = opts.paymentRequiredHeader ?? null;
    this.checkoutUrl = opts.checkoutUrl ?? null;
    this.freeProbeUrl = opts.freeProbeUrl ?? null;
    this.body = opts.body ?? null;
  }
}

function normalizeOrigin(raw: string | undefined, fallback: string): string {
  const base = (raw || fallback).trim();
  return base.replace(/\/+$/, '');
}

function appendQueryParams(url: URL, params?: Record<string, unknown>): void {
  if (!params) return;
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      if (val.length > 0) {
        const allPrimitive = val.every(
          (item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean'
        );
        url.searchParams.set(
          key,
          allPrimitive ? val.map((item) => String(item)).join(',') : JSON.stringify(val)
        );
      }
    } else if (typeof val === 'object') {
      url.searchParams.set(key, JSON.stringify(val));
    } else {
      url.searchParams.set(key, String(val));
    }
  }
}

async function* parseSseStream(response: Response): AsyncGenerator<SseEventFrame, void, unknown> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundaryIdx = buffer.indexOf('\n\n');
      while (boundaryIdx !== -1) {
        const rawBlock = buffer.slice(0, boundaryIdx);
        buffer = buffer.slice(boundaryIdx + 2);
        boundaryIdx = buffer.indexOf('\n\n');

        let eventName = 'message';
        const dataLines: string[] = [];
        for (const rawLine of rawBlock.split(/\r?\n/)) {
          if (rawLine.startsWith('event:')) {
            eventName = rawLine.slice(6).trim();
          } else if (rawLine.startsWith('data:')) {
            dataLines.push(rawLine.slice(5).trimStart());
          }
        }
        if (dataLines.length === 0) continue;
        const rawData = dataLines.join('\n');
        let parsed: unknown = rawData;
        if (rawData !== '[DONE]') {
          try {
            parsed = JSON.parse(rawData);
          } catch {
            parsed = rawData;
          }
        }
        yield { event: eventName, rawData, data: parsed };
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Zero-dependency TypeScript/JavaScript client for **STRATA** (`https://strata.andque.com`).
 *
 * Provides deterministic, Zero-PII access to primary Japanese government & global registries:
 * - **Japan 13-digit Corporate Number JCN** (5,858,407 entities) & **NTA Qualified Invoice** (2,475,488 issuers)
 * - **FSA EDINET** securities filings, Going Concern flags & XBRL numeric amendments
 * - **MLIT Keishin** construction financial scores & Unified Government Qualification (62,630 suppliers)
 * - **METI CSCL** chemical registry, **MHLW Standards** (JP18, JSQI 2021, Cosmetics, Quasi-Drugs, Hospitals)
 * - **CAA FFC/FOSHU & OEM Plant Codes** (11,638 functional food filings & 10,265 factory mappings)
 * - **IAB ads.txt JCN** & `sellers.json` verified publisher directory (802 corporate domains)
 * - **Zengin Cutoff** & biller direct debit schedules (1,181 financial institutions)
 * - **JPO Patents**, **MLIT Reinfolib** & Supreme Court BIT foreclosures, **e-Stat**, **KAKENHI** & **Ekispert** station hazards
 *
 * Works across Node.js 18+, Cloudflare Workers, Deno, Bun, and Vercel Edge with zero runtime dependencies.
 * Pass a custom `fetch` (such as `wrapFetchWithPayment` from `@x402/fetch`) for automatic x402 micro-settlement.
 */
export class StrataClient {
  readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: FetchLike;
  private readonly userAgent: string;
  private readonly timeoutMs: number;
  private readonly defaultHeaders: Record<string, string>;
  private rpcCounter = 1;

  constructor(options: StrataClientOptions = {}) {
    this.baseUrl = normalizeOrigin(options.baseUrl, DEFAULT_STRATA_BASE_URL);
    this.apiKey = options.apiKey?.trim() || undefined;
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.userAgent = options.userAgent?.trim() || DEFAULT_STRATA_USER_AGENT;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.defaultHeaders = { ...(options.defaultHeaders || {}) };
  }

  private buildHeaders(extra?: Record<string, string>, includeAuth = false): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/json',
      ...this.defaultHeaders,
      ...(extra || {}),
    };
    if (includeAuth && this.apiKey && !headers['X-MCP-API-Key']) {
      headers['X-MCP-API-Key'] = this.apiKey;
    }
    return headers;
  }

  private async requestJson<T>(
    urlStr: string,
    init: RequestInit = {},
    includeAuth = false
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(urlStr, {
        ...init,
        headers: this.buildHeaders(init.headers as Record<string, string> | undefined, includeAuth),
        signal: init.signal ?? controller.signal,
      });
      const rawText = await res.text();
      let parsed: unknown = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = rawText;
        }
      }
      if (!res.ok) {
        const errMsg =
          (parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as Record<string, unknown>).error === 'string'
            ? String((parsed as Record<string, unknown>).error)
            : null) || `STRATA HTTP ${res.status} for ${urlStr}`;
        throw new StrataApiError({
          message: errMsg,
          status: res.status,
          url: urlStr,
          paymentRequiredHeader: res.headers.get('PAYMENT-REQUIRED'),
          checkoutUrl: res.headers.get('X-Strata-Checkout-Url'),
          freeProbeUrl: res.headers.get('X-Strata-Free-Probe-Url'),
          body: parsed,
        });
      }
      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetch the full STRATA machine-readable catalog (`GET /v1/catalog`), including dataset inventory counts,
   * stream pricing, rights registry, and Rekor verification endpoints.
   */
  async getCatalog(): Promise<Record<string, unknown>> {
    return this.requestJson<Record<string, unknown>>(`${this.baseUrl}/v1/catalog`, {
      method: 'GET',
    });
  }

  /**
   * Execute a zero-auth, `$0.00` 1st-floor inventory probe (`GET /gate/probe/:streamId`).
   * Returns `recordExists`, `matchedCount`, J-LIS `prefCode` / `cityCode`, `freeSamplePreview` (1 real record),
   * SHA-256 freshness digest, and Sigstore Rekor TAPP timestamp proof with no API key required.
   */
  async probe<TRecord = Record<string, unknown>>(
    streamId: StrataStreamId | string,
    params?: Record<string, unknown>
  ): Promise<StrataProbeResponse<TRecord>> {
    const url = new URL(`${this.baseUrl}/gate/probe/${encodeURIComponent(streamId)}`);
    appendQueryParams(url, params);
    return this.requestJson<StrataProbeResponse<TRecord>>(url.toString(), { method: 'GET' });
  }

  /**
   * Resolve a natural-language Japanese or English query (`GET /ask`) against all 47 STRATA datasets,
   * automatically extracting any **Japan 13-digit Corporate Number JCN** and returning a live 1-record preview.
   */
  async ask<TSample = StrataProbeResponse>(
    query: string,
    options: { method?: 'GET' | 'POST' } = {}
  ): Promise<StrataAskResponse<TSample>> {
    const method = options.method ?? 'GET';
    if (method === 'POST') {
      return this.requestJson<StrataAskResponse<TSample>>(`${this.baseUrl}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: query }),
      });
    }
    const url = new URL(`${this.baseUrl}/ask`);
    url.searchParams.set('q', query);
    return this.requestJson<StrataAskResponse<TSample>>(url.toString(), { method: 'GET' });
  }

  /**
   * Stream NLWeb Server-Sent Events (`event: metadata`, `event: result`, `event: done`) from `/ask`.
   */
  async *askStream(query: string): AsyncGenerator<SseEventFrame, void, unknown> {
    const url = new URL(`${this.baseUrl}/ask`);
    url.searchParams.set('q', query);
    url.searchParams.set('stream', 'true');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers: this.buildHeaders({ Accept: 'text/event-stream' }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new StrataApiError({
          message: `STRATA SSE HTTP ${res.status} for ${url.toString()}`,
          status: res.status,
          url: url.toString(),
          body: text,
        });
      }
      yield* parseSseStream(res);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * List available Model Context Protocol (MCP) tools on `POST /mcp` (`tools/list`).
   * Defaults to the 18 canonical tools (`profile: "canonical"`); pass `{ profile: "full" }` for all 161 compatible verb tools.
   */
  async listTools(options: { profile?: 'canonical' | 'full' } = {}): Promise<McpToolDefinition[]> {
    const suffix = options.profile === 'full' ? '?profile=full' : '';
    const rpcRes = await this.requestJson<{
      jsonrpc: '2.0';
      id: number;
      result?: { tools?: McpToolDefinition[] };
      error?: { code: number; message: string };
    }>(`${this.baseUrl}/mcp${suffix}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: this.rpcCounter++,
        method: 'tools/list',
        params: {},
      }),
    });
    if (rpcRes.error) {
      throw new StrataApiError({
        message: rpcRes.error.message,
        status: 400,
        url: `${this.baseUrl}/mcp${suffix}`,
        body: rpcRes,
      });
    }
    return rpcRes.result?.tools ?? [];
  }

  /**
   * Call any STRATA MCP tool via JSON-RPC 2.0 `tools/call` on `POST /mcp`.
   * Free 1st-floor tools (`list_data_streams`, `probe_stream_inventory`) require no authentication.
   * Paid 2nd-floor `query_*` tools use `apiKey` (`X-MCP-API-Key`).
   */
  async callTool<TResult = Record<string, unknown>>(
    name: StrataCanonicalToolName | string,
    args: Record<string, unknown> = {}
  ): Promise<TResult> {
    const rpcRes = await this.requestJson<{
      jsonrpc: '2.0';
      id: number;
      result?: {
        content?: Array<{ type: string; text?: string }>;
        structuredContent?: TResult;
        isError?: boolean;
      };
      error?: { code: number; message: string };
    }>(
      `${this.baseUrl}/mcp`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: this.rpcCounter++,
          method: 'tools/call',
          params: { name, arguments: args },
        }),
      },
      true
    );

    if (rpcRes.error) {
      throw new StrataApiError({
        message: rpcRes.error.message,
        status: 400,
        url: `${this.baseUrl}/mcp`,
        body: rpcRes,
      });
    }
    if (rpcRes.result?.structuredContent !== undefined) {
      return rpcRes.result.structuredContent;
    }
    const firstText = rpcRes.result?.content?.[0]?.text;
    if (firstText) {
      try {
        return JSON.parse(firstText) as TResult;
      } catch {
        return firstText as unknown as TResult;
      }
    }
    return (rpcRes.result ?? {}) as TResult;
  }

  /**
   * Query an HTTP 402 x402 endpoint (`/gate/x402/:streamId`).
   * Configure `StrataClient({ fetch: wrapFetchWithPayment(fetch, x402Client) })` via `@x402/fetch`
   * to settle per-call micro-payments automatically with settle-on-success protection.
   */
  async queryX402<TItem = Record<string, unknown>>(
    streamId: StrataStreamId | string,
    params: Record<string, unknown> = {},
    method: 'GET' | 'POST' = 'GET'
  ): Promise<StrataStreamResponse<TItem>> {
    if (method === 'POST') {
      return this.requestJson<StrataStreamResponse<TItem>>(
        `${this.baseUrl}/gate/x402/${encodeURIComponent(streamId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }
      );
    }
    const url = new URL(`${this.baseUrl}/gate/x402/${encodeURIComponent(streamId)}`);
    appendQueryParams(url, params);
    return this.requestJson<StrataStreamResponse<TItem>>(url.toString(), { method: 'GET' });
  }

  private async executePaidStream<TItem = Record<string, unknown>>(
    toolName: StrataCanonicalToolName,
    streamId: StrataStreamId,
    params: Record<string, unknown>
  ): Promise<StrataStreamResponse<TItem>> {
    if (this.apiKey) {
      return this.callTool<StrataStreamResponse<TItem>>(toolName, params);
    }
    return this.queryX402<TItem>(streamId, params, 'POST');
  }

  /**
   * Zero-auth `$0.00` probe for **Japan 13-digit Corporate Number JCN** (5,858,407 entities),
   * **NTA Qualified Invoice** registration/revocation, GLEIF LEI, Unified Government Qualification,
   * **FSA EDINET** Going Concern/amendment flags, and OFAC organizational sanctions.
   */
  async probeCorporateRegistry(params: CorporateRegistryParams): Promise<StrataProbeResponse> {
    return this.probe('jp-entity-reputation', params);
  }

  /**
   * Query **Japan 13-digit Corporate Number JCN** (5,858,407 entities), **NTA Qualified Invoice** (2,475,488 issuers),
   * co-located virtual office address density, GLEIF LEI, Unified Government Qualification (62,630 suppliers),
   * **FSA EDINET** 75-day Going Concern & XBRL amendments, and OFAC organizational sanctions (`query_corporate_registry`).
   */
  async queryCorporateRegistry<TItem = Record<string, unknown>>(
    params: CorporateRegistryParams
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>('query_corporate_registry', 'jp-entity-reputation', params);
  }

  /**
   * Query live Domain DNS (A/AAAA/NS/MX/TXT), RDAP dates, SPF/DMARC deliverability score, HTTP TTFB,
   * and `/llms.txt` B2A Readiness Tier (`query_domain_posture`).
   */
  async queryDomainPosture<TItem = Record<string, unknown>>(
    params: DomainPostureParams
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>('query_domain_posture', 'domain-lookup', params);
  }

  /**
   * Query Greenhouse, Lever, Ashby, and domestic career boards with SHA-256 per-job hiring delta tracking (`query_ats_jobs`).
   */
  async queryAtsJobs<TItem = Record<string, unknown>>(
    params: AtsJobsParams
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>('query_ats_jobs', 'ats-jobs', params);
  }

  /**
   * Query real-time Google Autocomplete related queries and daily trending searches by country (`query_search_trends`).
   */
  async querySearchTrends<TItem = Record<string, unknown>>(
    params: SearchTrendsParams
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>('query_search_trends', 'google-trends', params);
  }

  /**
   * Query Supreme Court BIT real estate foreclosure opening results & auction notices across 47 prefectures,
   * enriched with **MLIT Reinfolib** valuation context and NIED J-SHIS seismic amplification factors (`query_court_foreclosures`).
   */
  async queryCourtForeclosures<TItem = Record<string, unknown>>(
    params: CourtForeclosuresParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_court_foreclosures',
      'jp-court-real-estate-auctions',
      params
    );
  }

  /**
   * Query Japan Corporate KYB Registry Deltas and specialized JCN-linked sub-layers (`query_regulatory_recalls`):
   * - **CAA FFC/FOSHU & OEM Plant Codes** (`functional_food_claims`, `foshu_tokuho_claims`, `caa_manufacturing_plant_codes`)
   * - **Zengin Cutoff** & biller direct debit schedules (`direct_debit_registry`, `bank_debit_cutoff_facts`, `biller_debit_schedules`)
   * - **IAB ads.txt JCN** & `sellers.json` verified publisher directory (`corp_publisher_adstxt_sellers_map`)
   * - MHLW labor law violations, JFTC/CAA/MLIT dispositions, MOE PRTR chemical plants, METI champions, ISA support orgs, and 47-prefecture municipal fiscal scorecards.
   */
  async queryRegulatoryRecalls<TItem = Record<string, unknown>>(
    params: RegulatoryRecallsParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_regulatory_recalls',
      'jp-company-kyb-registry-delta',
      params
    );
  }

  /**
   * Query MIC Giteki radio equipment certifications, SMEA KKJ public procurement tenders, Digital Agency J-Grants subsidies,
   * **MLIT Keishin** construction financial evaluation scores (`subLayer: "keishin_financials"`), and product recall checkpoints (`query_procurement_tenders`).
   */
  async queryProcurementTenders<TItem = Record<string, unknown>>(
    params: ProcurementTendersParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_procurement_tenders',
      'jp-giteki-tenders-intel',
      params
    );
  }

  /**
   * Query U.S. CISA Known Exploited Vulnerabilities (KEV), URLhaus malware IOCs, and live AI/Cloud provider status (`query_cyber_advisories`).
   */
  async queryCyberAdvisories<TItem = Record<string, unknown>>(
    params: CyberAdvisoriesParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_cyber_advisories',
      'cisa-kev-threat-ai-status',
      params
    );
  }

  /**
   * Query MHLW national hospital directory (7,715 hospitals), elderly care & childcare building specs,
   * **MHLW Standards** (JP18 Pharmacopoeia, JSQI 2021, Cosmetic Standards, Quasi-Drug Approval Standards),
   * **METI CSCL** chemical MITI/CAS registry, and US FDA 21 CFR / EU CosIng / California Prop 65 regulatory bridges (`query_medical_facilities`).
   */
  async queryMedicalFacilities<TItem = Record<string, unknown>>(
    params: MedicalFacilitiesParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_medical_facilities',
      'jp-healthcare-hospitals-directory',
      params
    );
  }

  /**
   * Query **FSA EDINET** corporate financial disclosures, Going Concern notes, XBRL amendment diffs,
   * MOF JGB yields, National Diet proceedings, and e-Gov statutes (`query_securities_filings`).
   */
  async querySecuritiesFilings<TItem = Record<string, unknown>>(
    params: SecuritiesFilingsParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_securities_filings',
      'jp-edinet-financial-macro-feed',
      params
    );
  }

  /**
   * Query **JPO Patents** corporate patent/design/trademark examination filings and Japanese SaaS pricing/ToS SHA-256 deltas (`query_patent_filings`).
   */
  async queryPatentFilings<TItem = Record<string, unknown>>(
    params: PatentFilingsParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_patent_filings',
      'jp-patent-saas-b2a-delta',
      params
    );
  }

  /**
   * Query Tokyo Metropolitan Central Wholesale Market daily reports, **e-Stat** construction starts & macro series,
   * MLIT PLATEAU 3D urban models, and JMA seismic/weather telemetry (`query_wholesale_markets`).
   */
  async queryWholesaleMarkets<TItem = Record<string, unknown>>(
    params: WholesaleMarketsParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_wholesale_markets',
      'jp-real-economy-geospatial-feed',
      params
    );
  }

  /**
   * Query the deterministic ANSR Golf Expected Value (EV), Strokes Gained (SG), and course hole strategy engine
   * across 2,005 Japan golf courses and 157,480 shot/putt profiles (`query_golf_strategy`).
   */
  async queryGolfStrategy<TItem = Record<string, unknown>>(
    params: GolfStrategyParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>('query_golf_strategy', 'ansr-golf-ev-engine', params);
  }

  /**
   * Query GSI elevation/reverse geocoding, **Ekispert**-aligned station hub coordinates, NIED J-SHIS point seismic hazard profiles,
   * and **MLIT Reinfolib** / medical / welfare geospatial radius POIs (`query_seismic_hazards`).
   */
  async querySeismicHazards<TItem = Record<string, unknown>>(
    params: SeismicHazardsParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_seismic_hazards',
      'jp-places-poi-geospatial-intel',
      params
    );
  }

  /**
   * Query OLIPAI quantitative TCG collectibles SKU floor prices (JPY/USD/EUR) and cross-venue spread telemetry (`query_collectibles_pricing`).
   */
  async queryCollectiblesPricing<TItem = Record<string, unknown>>(
    params: CollectiblesPricingParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_collectibles_pricing',
      'olipai-jp-tcg-collectibles-market',
      params
    );
  }

  /**
   * Query OpenAlex, NIH NCBI PubMed, **KAKENHI** / CiNii, and J-STAGE corporate & academic R&D bibliographic citation metadata (`query_scientific_literature`).
   */
  async queryScientificLiterature<TItem = Record<string, unknown>>(
    params: ScientificLiteratureParams = {}
  ): Promise<StrataStreamResponse<TItem>> {
    return this.executePaidStream<TItem>(
      'query_scientific_literature',
      'jp-academic-rnd-patent-citation-feed',
      params
    );
  }
}

/**
 * Zero-dependency TypeScript/JavaScript client for **BODY** (`https://body.andque.com`),
 * the deterministic primary-source health supplement & OTC ingredient X-Ray server.
 *
 * Cross-references **NIH DSLD 214,780** U.S. dietary supplement labels, **MHLW Standards** (JP18 Pharmacopoeia,
 * Quasi-Drug Approval Standards, Nutrient Function Food standards), **CAA FFC/FOSHU & OEM Plant Codes**
 * (11,638 functional food filings & 10,265 OEM factory mappings linked to **Japan 13-digit Corporate Number JCN**),
 * **FSA EDINET** D2C financial benchmarks, PubMed human RCTs, openFDA CAERS/recalls, and California Prop 65 limits.
 */
export class BodyClient {
  readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly userAgent: string;
  private readonly timeoutMs: number;
  private readonly defaultHeaders: Record<string, string>;
  private rpcCounter = 1;

  constructor(options: BodyClientOptions = {}) {
    this.baseUrl = normalizeOrigin(options.baseUrl, DEFAULT_BODY_BASE_URL);
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.userAgent = options.userAgent?.trim() || DEFAULT_STRATA_USER_AGENT;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.defaultHeaders = { ...(options.defaultHeaders || {}) };
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      'User-Agent': this.userAgent,
      Accept: 'application/json',
      ...this.defaultHeaders,
      ...(extra || {}),
    };
  }

  private async requestJson<T>(urlStr: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(urlStr, {
        ...init,
        headers: this.buildHeaders(init.headers as Record<string, string> | undefined),
        signal: init.signal ?? controller.signal,
      });
      const rawText = await res.text();
      let parsed: unknown = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = rawText;
        }
      }
      if (!res.ok) {
        throw new StrataApiError({
          message: `BODY HTTP ${res.status} for ${urlStr}`,
          status: res.status,
          url: urlStr,
          paymentRequiredHeader: res.headers.get('PAYMENT-REQUIRED'),
          body: parsed,
        });
      }
      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Run an NLWeb 1.0 6-module primary-source X-Ray (`GET /ask?q=...`) on any supplement ingredient,
   * OTC generic, or cosmetic active (Japanese or English). Zero authentication required.
   */
  async ask(query: string): Promise<BodyAskResponse> {
    const url = new URL(`${this.baseUrl}/ask`);
    url.searchParams.set('q', query);
    return this.requestJson<BodyAskResponse>(url.toString(), { method: 'GET' });
  }

  /**
   * Stream NLWeb 1.0 Server-Sent Events (`event: metadata`, `event: result`, `event: done`) from `GET /ask?stream=true`.
   */
  async *askStream(query: string): AsyncGenerator<SseEventFrame, void, unknown> {
    const url = new URL(`${this.baseUrl}/ask`);
    url.searchParams.set('q', query);
    url.searchParams.set('stream', 'true');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers: this.buildHeaders({ Accept: 'text/event-stream' }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new StrataApiError({
          message: `BODY SSE HTTP ${res.status} for ${url.toString()}`,
          status: res.status,
          url: url.toString(),
          body: await res.text(),
        });
      }
      yield* parseSseStream(res);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * List all 5 public read-only MCP tools on `https://body.andque.com/mcp`.
   */
  async listTools(): Promise<McpToolDefinition[]> {
    const rpcRes = await this.requestJson<{
      jsonrpc: '2.0';
      id: number;
      result?: { tools?: McpToolDefinition[] };
      error?: { code: number; message: string };
    }>(`${this.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: this.rpcCounter++,
        method: 'tools/list',
        params: {},
      }),
    });
    if (rpcRes.error) {
      throw new StrataApiError({
        message: rpcRes.error.message,
        status: 400,
        url: `${this.baseUrl}/mcp`,
        body: rpcRes,
      });
    }
    return rpcRes.result?.tools ?? [];
  }

  /**
   * Call any of the 5 public read-only MCP tools on `https://body.andque.com/mcp` with zero authentication required.
   */
  async callTool<TResult = Record<string, unknown>>(
    name: BodyMcpToolName | string,
    args: Record<string, unknown> = {}
  ): Promise<TResult> {
    const rpcRes = await this.requestJson<{
      jsonrpc: '2.0';
      id: number;
      result?: {
        content?: Array<{ type: string; text?: string }>;
        structuredContent?: TResult;
      };
      error?: { code: number; message: string };
    }>(`${this.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: this.rpcCounter++,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    });
    if (rpcRes.error) {
      throw new StrataApiError({
        message: rpcRes.error.message,
        status: 400,
        url: `${this.baseUrl}/mcp`,
        body: rpcRes,
      });
    }
    if (rpcRes.result?.structuredContent !== undefined) {
      return rpcRes.result.structuredContent;
    }
    const firstText = rpcRes.result?.content?.[0]?.text;
    if (firstText) {
      try {
        return JSON.parse(firstText) as TResult;
      } catch {
        return firstText as unknown as TResult;
      }
    }
    return (rpcRes.result ?? {}) as TResult;
  }

  /**
   * Run a full 6-module primary-source X-Ray (`xray_health_ingredient`) covering PMD Act Art. 66/68 classification,
   * PubMed human RCTs, **CAA FFC/FOSHU & OEM Plant Codes**, **NIH DSLD 214,780** chelate vs oxide form audit,
   * **FSA EDINET** D2C financial ratios, and California Prop 65 heavy metal Safe Harbor limits.
   */
  async xrayHealthIngredient(query: string): Promise<Record<string, unknown>> {
    return this.callTool('xray_health_ingredient', { query });
  }

  /**
   * Search the U.S. **NIH DSLD 214,780** dietary supplement label database (`search_dsld_us_supplements`)
   * for brand names, UPC/GTIN barcodes, active chemical forms, mg per serving, and excipients.
   */
  async searchDsldSupplements(query: string, limit = 4): Promise<Record<string, unknown>> {
    return this.callTool('search_dsld_us_supplements', { query, limit });
  }

  /**
   * Look up **MHLW Standards** (JP18 Japanese Pharmacopoeia, Quasi-Drug Approval Standards, Nutrient Function Food standards)
   * and verified domestic OTC generic equivalents (`find_jp_otc_generic_equivalents`).
   */
  async findJpOtcGenericEquivalents(query: string): Promise<Record<string, unknown>> {
    return this.callTool('find_jp_otc_generic_equivalents', { query });
  }

  /**
   * Reverse-trace **CAA FFC/FOSHU & OEM Plant Codes** (10,265 filings / 7,515 OEM pairs) to identify contract
   * OEM manufacturers linked to **Japan 13-digit Corporate Number JCN** (`trace_caa_supplement_oem_plant`).
   */
  async traceCaaSupplementOemPlant(query: string): Promise<Record<string, unknown>> {
    return this.callTool('trace_caa_supplement_oem_plant', { query });
  }

  /**
   * Retrieve the 6-month-ahead Japanese supplement ingredient trend forecast aggregated from 11,638 CAA Functional Food
   * filings alongside live U.S. openFDA Class I recalls and CAERS adverse event statistics (`get_ingredient_weather_and_fda_alerts`).
   */
  async getIngredientWeatherAndFdaAlerts(): Promise<Record<string, unknown>> {
    return this.callTool('get_ingredient_weather_and_fda_alerts', {});
  }
}
