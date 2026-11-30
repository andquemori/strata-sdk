/**
 * Canonical STRATA data stream identifiers served at `https://strata.andque.com`.
 */
export type StrataStreamId =
  | 'jp-entity-reputation'
  | 'domain-lookup'
  | 'ats-jobs'
  | 'google-trends'
  | 'jp-court-real-estate-auctions'
  | 'jp-company-kyb-registry-delta'
  | 'jp-giteki-tenders-intel'
  | 'cisa-kev-threat-ai-status'
  | 'jp-healthcare-hospitals-directory'
  | 'jp-edinet-financial-macro-feed'
  | 'jp-patent-saas-b2a-delta'
  | 'jp-real-economy-geospatial-feed'
  | 'ansr-golf-ev-engine'
  | 'jp-places-poi-geospatial-intel'
  | 'olipai-jp-tcg-collectibles-market'
  | 'jp-academic-rnd-patent-citation-feed';

/**
 * Canonical 18 MCP tool names exposed at `https://strata.andque.com/mcp`.
 */
export type StrataCanonicalToolName =
  | 'list_data_streams'
  | 'probe_stream_inventory'
  | 'query_domain_posture'
  | 'query_ats_jobs'
  | 'query_search_trends'
  | 'query_court_foreclosures'
  | 'query_regulatory_recalls'
  | 'query_procurement_tenders'
  | 'query_cyber_advisories'
  | 'query_medical_facilities'
  | 'query_securities_filings'
  | 'query_patent_filings'
  | 'query_wholesale_markets'
  | 'query_golf_strategy'
  | 'query_seismic_hazards'
  | 'query_collectibles_pricing'
  | 'query_scientific_literature'
  | 'query_corporate_registry';

/**
 * Specialized regulatory, corporate, industrial, and scientific sub-layers across STRATA streams.
 */
export type StrataSubLayer =
  | 'caa_manufacturing_plant_codes'
  | 'moe_prtr_chemical_facilities'
  | 'meti_manufacturing_champions'
  | 'kobutsu_url_ledger'
  | 'prefecture_fiscal_and_local_kings'
  | 'foshu_tokuho_claims'
  | 'functional_food_claims'
  | 'jftc_caa_agency_dispositions'
  | 'harvest_labor_violations'
  | 'mlit_negative_dispositions'
  | 'construction_and_manufacturing_specs'
  | 'stratapop_ip_catalog'
  | 'direct_debit_registry'
  | 'bank_debit_cutoff_facts'
  | 'biller_debit_schedules'
  | 'gov_unified_qualifications'
  | 'isa_registered_support_orgs_jcn'
  | 'corp_publisher_adstxt_sellers_map'
  | 'mhlw_cosmetic_standards'
  | 'approved_food_additives'
  | 'eu_cosing_jp_bridge'
  | 'mhlw_jsqi_2021_index'
  | 'jp18_and_nutrient_standards'
  | 'meti_cscl_chemical_registry'
  | 'us_fda_jp_eu_regulatory_bridge'
  | 'mhlw_quasi_drug_approval_standards'
  | 'mhlw_elderly_care_facilities_jcn'
  | 'cfa_childcare_facilities_jcn'
  | 'facility_brand_operator_links'
  | 'us_ca_prop65_jp_chemical_bridge'
  | 'golf_club_head_shaft_physics'
  | 'keishin_financials'
  | 'product_compliance_checkpoint';

/**
 * Canonical 5 public read-only MCP tools exposed at `https://body.andque.com/mcp`.
 */
export type BodyMcpToolName =
  | 'xray_health_ingredient'
  | 'search_dsld_us_supplements'
  | 'find_jp_otc_generic_equivalents'
  | 'trace_caa_supplement_oem_plant'
  | 'get_ingredient_weather_and_fda_alerts';

/**
 * Custom `fetch` implementation compatible with Web Fetch API and `@x402/fetch`.
 */
export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

/**
 * Configuration options for {@link StrataClient}.
 */
export interface StrataClientOptions {
  /** Base origin URL. Defaults to `"https://strata.andque.com"`. */
  baseUrl?: string;
  /** Optional MCP API key sent as `X-MCP-API-Key` for paid 2nd-floor MCP calls. */
  apiKey?: string;
  /**
   * Optional custom `fetch` implementation (for example, `wrapFetchWithPayment(fetch, client)`
   * from `@x402/fetch` to settle HTTP 402 x402 micro-payments automatically).
   */
  fetch?: FetchLike;
  /** Explicit HTTP `User-Agent` header. Defaults to `"andq-strata-sdk-js/1.0.0"`. */
  userAgent?: string;
  /** Per-request timeout in milliseconds. Defaults to `30000`. */
  timeoutMs?: number;
  /** Additional static headers merged into every request. */
  defaultHeaders?: Record<string, string>;
}

/**
 * Configuration options for {@link BodyClient}.
 */
export interface BodyClientOptions {
  /** Base origin URL. Defaults to `"https://body.andque.com"`. */
  baseUrl?: string;
  /** Optional custom `fetch` implementation (compatible with `@x402/fetch`). */
  fetch?: FetchLike;
  /** Explicit HTTP `User-Agent` header. Defaults to `"andq-strata-sdk-js/1.0.0"`. */
  userAgent?: string;
  /** Per-request timeout in milliseconds. Defaults to `30000`. */
  timeoutMs?: number;
  /** Additional static headers merged into every request. */
  defaultHeaders?: Record<string, string>;
}

/**
 * Sigstore Rekor TAPP cryptographic timestamp seal metadata attached to STRATA responses.
 */
export interface TappSealMetadata {
  batchDateJst?: string | null;
  merkleRootSha256?: string | null;
  tappEntryId?: string | null;
  sealedAt?: string | null;
  [key: string]: unknown;
}

/**
 * Zero-auth `$0.00` 1st-floor inventory probe response (`GET /gate/probe/:streamId`).
 */
export interface StrataProbeResponse<TRecord = Record<string, unknown>> {
  ok: boolean;
  handshake?: string;
  releaseVersion?: string;
  streamId: string;
  targetKey: string;
  recordExists: boolean;
  matchedCount?: number | null;
  lookupStatus?: string;
  currentHash: string | null;
  freshWithin24h: boolean;
  cacheTtlSeconds: number;
  source_license: string;
  cleanProvenanceBadge: readonly string[];
  sealStatus: string;
  tappSeal?: TappSealMetadata | null;
  x402PriceUsd: string;
  paidEndpoint: string;
  corporateNumber?: string | null;
  prefCode: string | null;
  cityCode: string | null;
  prefecture?: string | null;
  municipality?: string | null;
  corporateDossier?: Record<string, unknown> | null;
  freeSamplePreview?: (Record<string, unknown> & {
    sampleRecord?: TRecord | null;
    matchedCount?: number | null;
    note?: string;
  }) | null;
  purchaseOptions?: Record<string, unknown>;
  probedAt: string;
  [key: string]: unknown;
}

/**
 * NLWeb `/ask` catalog & entity resolution response from `https://strata.andque.com/ask`.
 */
export interface StrataAskResponse<TSample = StrataProbeResponse> {
  ok: boolean;
  resolution: {
    query: string;
    rejectionKind: string;
    extractedJcn?: string | null;
    answerLeadJa?: string;
    answerDetailJa?: string;
    primaryProbePath?: string | null;
    primaryDatasetSlug?: string | null;
    matchedDatasets?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  liveSample: TSample | null;
}

/**
 * Server-Sent Event frame emitted by `/ask` when `stream: true` or `Accept: text/event-stream` is used.
 */
export interface SseEventFrame<TData = unknown> {
  event: string;
  rawData: string;
  data: TData;
}

/**
 * MCP tool descriptor returned by `tools/list`.
 */
export interface McpToolDefinition {
  name: string;
  title?: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties?: Record<string, unknown>;
    required?: string[];
    [key: string]: unknown;
  };
  outputSchema?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
}

/**
 * Structured 2nd-floor stream response returned by MCP `tools/call` or `/gate/x402/:streamId`.
 */
export interface StrataStreamResponse<TItem = Record<string, unknown>> {
  streamId: string;
  success: boolean;
  partialResult: boolean;
  lookupStatus?: string;
  offset?: number;
  returnedCount?: number;
  source_license: string;
  cleanProvenanceBadge: readonly string[];
  sealStatus: string;
  tappSeal?: TappSealMetadata | null;
  sha256Digest?: string;
  generated_at: string;
  cache_ttl_seconds: number;
  items: TItem[];
  stats?: Record<string, unknown>;
  x402Receipt?: Record<string, unknown> | null;
  [key: string]: unknown;
}

/**
 * Parameters for Japan Corporate Clean Stratigraphy DB (`jp-entity-reputation` / `query_corporate_registry`).
 */
export interface CorporateRegistryParams {
  mode?:
    | 'lookup'
    | 'batch'
    | 'screen'
    | 'filter'
    | 'gleif_lei'
    | 'ofac_sanctions'
    | 'gov_qualification'
    | 'edinet_gc_amendments';
  corporateNumber?: string;
  corporateNumbers?: string[];
  domain?: string;
  domains?: string[];
  lei?: string;
  walletAddress?: string;
  entityName?: string;
  assetSymbol?: string;
  qualificationGrade?: 'A' | 'B' | 'C' | 'D';
  minQualificationGrade?: 'A' | 'B' | 'C' | 'D';
  companyScale?: 'large' | 'sme' | 'micro';
  edinetCode?: string;
  secCode?: string;
  docId?: string;
  goingConcernOnly?: boolean;
  amendmentsOnly?: boolean;
  prefectureCode?: string;
  prefecture?: string;
  city?: string;
  maxAddressDensity?: number;
  excludeHighDensity50Plus?: boolean;
  requireInvoiceRegistered?: boolean;
  requireRealBusinessSignal?: boolean;
  excludeParrySpamObserved?: boolean;
  includeWeakAliases?: boolean;
  strictExcludeUnobserved?: boolean;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for Domain DNS, SPF/DMARC, RDAP & B2A Readiness lookup (`domain-lookup` / `query_domain_posture`).
 */
export interface DomainPostureParams {
  domain?: string;
  domains?: string[];
  includeEmailPosture?: boolean;
  includeRdap?: boolean;
  includeHttpTech?: boolean;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for Multi-ATS Career Boards & SHA-256 Hiring Deltas (`ats-jobs` / `query_ats_jobs`).
 */
export interface AtsJobsParams {
  boards?: Array<{ ats?: 'greenhouse' | 'lever' | 'ashby'; boardSlug: string; companyName?: string }>;
  ats?: 'greenhouse' | 'lever' | 'ashby';
  boardSlug?: string;
  includeDelta?: boolean;
  includeDescriptionText?: boolean;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for Google Autocomplete & Daily Search Trends (`google-trends` / `query_search_trends`).
 */
export interface SearchTrendsParams {
  keywords?: string[] | string;
  geo?: string;
  includeRelatedQueries?: boolean;
  includeTrendingNow?: boolean;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for Supreme Court BIT Real Estate Foreclosure Auctions (`jp-court-real-estate-auctions` / `query_court_foreclosures`).
 */
export interface CourtForeclosuresParams {
  stage?: 'all' | 'opening_results' | 'period_notices';
  prefecture?: string;
  municipality?: string;
  court?: string;
  caseNumber?: string;
  propertyKind?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for Corporate KYB Delta, CAA FFC/FOSHU & OEM Plant Codes, Zengin Cutoff, IAB ads.txt JCN, PRTR & Dispositions (`jp-company-kyb-registry-delta` / `query_regulatory_recalls`).
 */
export interface RegulatoryRecallsParams {
  category?: string;
  subLayer?: StrataSubLayer | string;
  corporateNumber?: string;
  prefecture?: string;
  keyword?: string;
  qualificationGrade?: 'A' | 'B' | 'C' | 'D';
  relationshipFilter?: string;
  sector?: string;
  includeCorporateDossier?: boolean;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for MIC Giteki, SMEA KKJ Public Tenders, J-Grants Subsidies & MLIT Keishin (`jp-giteki-tenders-intel` / `query_procurement_tenders`).
 */
export interface ProcurementTendersParams {
  feedType?: string;
  subLayer?: 'keishin_financials' | 'product_compliance_checkpoint' | string;
  prefecture?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for CISA KEV Exploited CVEs & Cloud/LLM Status (`cisa-kev-threat-ai-status` / `query_cyber_advisories`).
 */
export interface CyberAdvisoriesParams {
  feedType?: 'all' | 'cisa_kev' | 'urlhaus_ioc' | 'ai_cloud_status';
  cveId?: string;
  vendorOrProject?: string;
  ransomwareOnly?: boolean;
  operationalStatus?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for MHLW Hospitals, Welfare Facilities, MHLW Standards, METI CSCL & FDA/EU/Prop65 Bridges (`jp-healthcare-hospitals-directory` / `query_medical_facilities`).
 */
export interface MedicalFacilitiesParams {
  subLayer?: StrataSubLayer | string;
  prefCode?: string;
  prefecture?: string;
  casNumber?: string;
  onlyWithWebsite?: boolean;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for FSA EDINET Corporate Disclosures, JGB Yields, Diet & e-Gov Statutes (`jp-edinet-financial-macro-feed` / `query_securities_filings`).
 */
export interface SecuritiesFilingsParams {
  feedType?: string;
  edinetCode?: string;
  secCode?: string;
  goingConcernOnly?: boolean;
  amendmentsOnly?: boolean;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for JPO Patents & SaaS Pricing/ToS SHA-256 Delta (`jp-patent-saas-b2a-delta` / `query_patent_filings`).
 */
export interface PatentFilingsParams {
  feedType?: string;
  corporateNumber?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for Tokyo Central Wholesale Market, e-Stat, PLATEAU & JMA Macro Feeds (`jp-real-economy-geospatial-feed` / `query_wholesale_markets`).
 */
export interface WholesaleMarketsParams {
  feedType?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for ANSR Golf Strokes Gained & Expected Value Engine (`ansr-golf-ev-engine` / `query_golf_strategy`).
 */
export interface GolfStrategyParams {
  mode?: 'ev' | 'sg' | 'strategy' | 'course';
  skillLevel?: string;
  distance?: number;
  unit?: 'yards' | 'meters' | 'feet';
  lie?: string;
  stage?: string;
  courseId?: string;
  query?: string;
  holeNumber?: number;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for GSI Elevation, Ekispert Station Hubs, NIED J-SHIS & MLIT Reinfolib Geospatial POIs (`jp-places-poi-geospatial-intel` / `query_seismic_hazards`).
 */
export interface SeismicHazardsParams {
  areaOrStation?: string;
  query?: string;
  lat?: number;
  lon?: number;
  radiusKm?: number;
  category?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for OLIPAI Quantitative TCG Collectibles Floor Price & Spread Index (`olipai-jp-tcg-collectibles-market` / `query_collectibles_pricing`).
 */
export interface CollectiblesPricingParams {
  game?: 'pokemon' | 'yugioh' | 'mtg' | 'mtg_jp' | 'onepiece' | string;
  keyword?: string;
  rarity?: string;
  setOrExpansion?: string;
  minFloorPriceJpy?: number;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * Parameters for OpenAlex, NIH PubMed, KAKENHI / CiNii & J-STAGE R&D Citations (`jp-academic-rnd-patent-citation-feed` / `query_scientific_literature`).
 */
export interface ScientificLiteratureParams {
  feedType?: string;
  keyword?: string;
  minCitationCount?: number;
  openAccessOnly?: boolean;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

/**
 * NLWeb 1.0 primary-source supplement & OTC ingredient X-Ray response from `https://body.andque.com/ask`.
 */
export interface BodyAskResponse {
  protocol: 'NLWeb/1.0' | string;
  query_id: string;
  query: string;
  generated_at: string;
  purposeSummaryJa: string;
  reverseLookupMatches?: unknown;
  plainVerdict?: Record<string, unknown>;
  answer: string;
  schemaOrg?: Record<string, unknown>;
  results?: Array<Record<string, unknown>>;
  xray: Record<string, unknown>;
  citations?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}
