"""Type definitions and canonical constants for the ``strata-jp`` Python SDK."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional, Sequence, Tuple, TypedDict

StrataStreamId = Literal[
    "jp-entity-reputation",
    "domain-lookup",
    "ats-jobs",
    "google-trends",
    "jp-court-real-estate-auctions",
    "jp-company-kyb-registry-delta",
    "jp-giteki-tenders-intel",
    "cisa-kev-threat-ai-status",
    "jp-healthcare-hospitals-directory",
    "jp-edinet-financial-macro-feed",
    "jp-patent-saas-b2a-delta",
    "jp-real-economy-geospatial-feed",
    "ansr-golf-ev-engine",
    "jp-places-poi-geospatial-intel",
    "olipai-jp-tcg-collectibles-market",
    "jp-academic-rnd-patent-citation-feed",
]

StrataCanonicalToolName = Literal[
    "list_data_streams",
    "probe_stream_inventory",
    "query_domain_posture",
    "query_ats_jobs",
    "query_search_trends",
    "query_court_foreclosures",
    "query_regulatory_recalls",
    "query_procurement_tenders",
    "query_cyber_advisories",
    "query_medical_facilities",
    "query_securities_filings",
    "query_patent_filings",
    "query_wholesale_markets",
    "query_golf_strategy",
    "query_seismic_hazards",
    "query_collectibles_pricing",
    "query_scientific_literature",
    "query_corporate_registry",
]

StrataSubLayer = Literal[
    "caa_manufacturing_plant_codes",
    "moe_prtr_chemical_facilities",
    "meti_manufacturing_champions",
    "kobutsu_url_ledger",
    "prefecture_fiscal_and_local_kings",
    "foshu_tokuho_claims",
    "functional_food_claims",
    "jftc_caa_agency_dispositions",
    "harvest_labor_violations",
    "mlit_negative_dispositions",
    "construction_and_manufacturing_specs",
    "stratapop_ip_catalog",
    "direct_debit_registry",
    "bank_debit_cutoff_facts",
    "biller_debit_schedules",
    "gov_unified_qualifications",
    "isa_registered_support_orgs_jcn",
    "corp_publisher_adstxt_sellers_map",
    "mhlw_cosmetic_standards",
    "approved_food_additives",
    "eu_cosing_jp_bridge",
    "mhlw_jsqi_2021_index",
    "jp18_and_nutrient_standards",
    "meti_cscl_chemical_registry",
    "us_fda_jp_eu_regulatory_bridge",
    "mhlw_quasi_drug_approval_standards",
    "mhlw_elderly_care_facilities_jcn",
    "cfa_childcare_facilities_jcn",
    "facility_brand_operator_links",
    "us_ca_prop65_jp_chemical_bridge",
    "golf_club_head_shaft_physics",
    "keishin_financials",
    "product_compliance_checkpoint",
]

BodyMcpToolName = Literal[
    "xray_health_ingredient",
    "search_dsld_us_supplements",
    "find_jp_otc_generic_equivalents",
    "trace_caa_supplement_oem_plant",
    "get_ingredient_weather_and_fda_alerts",
]

STRATA_STREAM_IDS: Tuple[StrataStreamId, ...] = (
    "jp-entity-reputation",
    "domain-lookup",
    "ats-jobs",
    "google-trends",
    "jp-court-real-estate-auctions",
    "jp-company-kyb-registry-delta",
    "jp-giteki-tenders-intel",
    "cisa-kev-threat-ai-status",
    "jp-healthcare-hospitals-directory",
    "jp-edinet-financial-macro-feed",
    "jp-patent-saas-b2a-delta",
    "jp-real-economy-geospatial-feed",
    "ansr-golf-ev-engine",
    "jp-places-poi-geospatial-intel",
    "olipai-jp-tcg-collectibles-market",
    "jp-academic-rnd-patent-citation-feed",
)

STRATA_CANONICAL_TOOLS: Tuple[StrataCanonicalToolName, ...] = (
    "list_data_streams",
    "probe_stream_inventory",
    "query_domain_posture",
    "query_ats_jobs",
    "query_search_trends",
    "query_court_foreclosures",
    "query_regulatory_recalls",
    "query_procurement_tenders",
    "query_cyber_advisories",
    "query_medical_facilities",
    "query_securities_filings",
    "query_patent_filings",
    "query_wholesale_markets",
    "query_golf_strategy",
    "query_seismic_hazards",
    "query_collectibles_pricing",
    "query_scientific_literature",
    "query_corporate_registry",
)

BODY_MCP_TOOLS: Tuple[BodyMcpToolName, ...] = (
    "xray_health_ingredient",
    "search_dsld_us_supplements",
    "find_jp_otc_generic_equivalents",
    "trace_caa_supplement_oem_plant",
    "get_ingredient_weather_and_fda_alerts",
)


class TappSealMetadata(TypedDict, total=False):
    """Sigstore Rekor TAPP cryptographic timestamp seal metadata."""

    batchDateJst: Optional[str]
    merkleRootSha256: Optional[str]
    tappEntryId: Optional[str]
    sealedAt: Optional[str]


class StrataProbeResponse(TypedDict, total=False):
    """Zero-auth $0.00 1st-floor inventory probe response from ``/gate/probe/{stream_id}``."""

    ok: bool
    handshake: str
    releaseVersion: str
    streamId: str
    targetKey: str
    recordExists: bool
    matchedCount: Optional[int]
    lookupStatus: str
    currentHash: Optional[str]
    freshWithin24h: bool
    cacheTtlSeconds: int
    source_license: str
    cleanProvenanceBadge: Sequence[str]
    sealStatus: str
    tappSeal: Optional[TappSealMetadata]
    x402PriceUsd: str
    paidEndpoint: str
    corporateNumber: Optional[str]
    prefCode: Optional[str]
    cityCode: Optional[str]
    prefecture: Optional[str]
    municipality: Optional[str]
    corporateDossier: Optional[Dict[str, Any]]
    freeSamplePreview: Optional[Dict[str, Any]]
    purchaseOptions: Dict[str, Any]
    probedAt: str


class StrataAskResponse(TypedDict, total=False):
    """NLWeb ``/ask`` catalog and entity resolution response from STRATA."""

    ok: bool
    resolution: Dict[str, Any]
    liveSample: Optional[StrataProbeResponse]


class SseEventFrame(TypedDict):
    """Parsed Server-Sent Event frame emitted by ``/ask?stream=true``."""

    event: str
    raw_data: str
    data: Any


class McpToolDefinition(TypedDict, total=False):
    """MCP JSON-RPC ``tools/list`` tool definition."""

    name: str
    title: str
    description: str
    inputSchema: Dict[str, Any]
    outputSchema: Dict[str, Any]
    annotations: Dict[str, Any]


class StrataStreamResponse(TypedDict, total=False):
    """Structured 2nd-floor stream response returned by MCP ``tools/call`` or x402."""

    streamId: str
    success: bool
    partialResult: bool
    lookupStatus: str
    offset: int
    returnedCount: int
    source_license: str
    cleanProvenanceBadge: Sequence[str]
    sealStatus: str
    tappSeal: Optional[TappSealMetadata]
    sha256Digest: str
    generated_at: str
    cache_ttl_seconds: int
    items: List[Dict[str, Any]]
    stats: Dict[str, Any]
    x402Receipt: Optional[Dict[str, Any]]


class BodyAskResponse(TypedDict, total=False):
    """NLWeb ``/ask`` response from BODY Supplement & OTC X-Ray."""

    protocol: str
    query_id: str
    query: str
    generated_at: str
    purposeSummaryJa: str
    plainVerdict: Dict[str, Any]
    results: List[Dict[str, Any]]
    citations: List[Dict[str, Any]]
