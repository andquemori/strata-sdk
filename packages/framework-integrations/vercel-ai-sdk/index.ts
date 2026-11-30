/**
 * Vercel AI SDK integration wrappers for STRATA (`https://strata.andque.com`)
 * and BODY (`https://body.andque.com`), backed by `@andq/strata`.
 *
 * Compatible with `ai` (`tool` + `jsonSchema`) as well as `@ai-sdk/mcp`
 * Streamable HTTP transport.
 */

import { BodyClient, StrataClient, type StrataStreamId } from '@andq/strata';

export interface JsonSchemaToolSpec<TArgs = Record<string, unknown>, TResult = unknown> {
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
  execute: (args: TArgs) => Promise<TResult>;
}

/**
 * Streamable HTTP MCP endpoints ready for Vercel AI SDK `experimental_createMCPClient`.
 */
export const STRATA_MCP_SERVER_CONFIG = {
  strata: {
    type: 'http' as const,
    url: 'https://strata.andque.com/mcp',
  },
  body: {
    type: 'http' as const,
    url: 'https://body.andque.com/mcp',
  },
};

/**
 * Creates STRATA tool specs for Vercel AI SDK `generateText` / `streamText`.
 * Pass an optional `wrapTool` helper (e.g. `(spec) => tool({ description: spec.description, parameters: jsonSchema(spec.inputSchema), execute: spec.execute })`)
 * to bind directly to your installed `ai` SDK version.
 */
export function createStrataVercelTools<TTool = JsonSchemaToolSpec>(
  options: {
    client?: StrataClient;
    wrapTool?: (spec: JsonSchemaToolSpec<any, any>) => TTool;
  } = {}
): Record<string, TTool> {
  const client = options.client ?? new StrataClient();
  const wrap = options.wrapTool ?? ((spec: JsonSchemaToolSpec<any, any>) => spec as unknown as TTool);

  return {
    strata_probe_corporate_jcn: wrap({
      description:
        'Zero-auth ($0.00) lookup for a Japan 13-digit Corporate Number JCN or corporate domain. Returns NTA Qualified Invoice status, JIS X 0401 prefCode, JIS X 0402 Mod-11 cityCode, and TAPP seal.',
      inputSchema: {
        type: 'object',
        properties: {
          corporateNumber: {
            type: 'string',
            description: '13-digit Japan Corporate Number (JCN), e.g. "6010001269339".',
          },
          domain: {
            type: 'string',
            description: 'Optional corporate website domain to resolve to JCN.',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { corporateNumber?: string; domain?: string }) =>
        client.probeCorporateRegistry(args),
    }),

    strata_probe_stream: wrap({
      description:
        'Zero-auth ($0.00) 1st-floor inventory probe across all 16 STRATA primary-source streams (FSA EDINET, MLIT Keishin, METI CSCL, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, Zengin Cutoff, JPO Patents, MLIT Reinfolib, e-Stat, KAKENHI, Ekispert).',
      inputSchema: {
        type: 'object',
        properties: {
          streamId: {
            type: 'string',
            description: 'Canonical STRATA stream ID (e.g. "jp-entity-reputation", "jp-edinet-financial-macro-feed").',
          },
          corporateNumber: {
            type: 'string',
            description: 'Optional 13-digit Japan Corporate Number JCN.',
          },
          query: {
            type: 'string',
            description: 'Optional keyword, CAS number, EDINET code, or station name.',
          },
        },
        required: ['streamId'],
        additionalProperties: false,
      },
      execute: async (args: { streamId: StrataStreamId; corporateNumber?: string; query?: string }) =>
        client.probe(args.streamId, {
          corporateNumber: args.corporateNumber,
          query: args.query,
        }),
    }),

    strata_ask_catalog: wrap({
      description:
        'Zero-auth ($0.00) NLWeb /ask natural-language and JCN resolution across 47 STRATA Japan corporate, financial, regulatory, patent, and geospatial datasets.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Natural-language query, regulatory topic, or 13-digit JCN.',
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: async (args: { query: string }) => client.ask(args.query),
    }),

    strata_query_corporate_registry: wrap({
      description:
        '2nd-floor query for Japan Corporate Clean Stratigraphy DB (Japan 13-digit Corporate Number JCN, NTA Qualified Invoice, GLEIF LEI, OFAC sanctions, Gov Unified Qualifications A-D, FSA EDINET Going Concern). Requires apiKey or x402 custom fetch.',
      inputSchema: {
        type: 'object',
        properties: {
          corporateNumber: { type: 'string', description: '13-digit Japan Corporate Number JCN.' },
          domain: { type: 'string', description: 'Corporate website domain.' },
          mode: {
            type: 'string',
            description: 'Lookup mode: lookup, screen, gleif_lei, ofac_sanctions, gov_qualification, edinet_gc_amendments.',
          },
          limit: { type: 'number', description: 'Maximum items returned.' },
        },
        additionalProperties: false,
      },
      execute: async (args: Record<string, unknown>) => client.queryCorporateRegistry(args),
    }),

    strata_query_securities_filings: wrap({
      description:
        '2nd-floor query for FSA EDINET securities filings, e-Stat macro indicators, and Zengin Cutoff direct-debit schedules. Requires apiKey or x402 custom fetch.',
      inputSchema: {
        type: 'object',
        properties: {
          corporateNumber: { type: 'string', description: '13-digit Japan Corporate Number JCN.' },
          edinetCode: { type: 'string', description: 'FSA EDINET filer code (e.g. "E02144").' },
          secCode: { type: 'string', description: '4- or 5-digit TSE securities code.' },
          query: { type: 'string', description: 'Company, biller, or macro indicator keyword.' },
          subLayer: {
            type: 'string',
            description: 'Optional sub-layer: direct_debit_registry, bank_debit_cutoff_facts, biller_debit_schedules.',
          },
          limit: { type: 'number', description: 'Maximum records returned.' },
        },
        additionalProperties: false,
      },
      execute: async (args: Record<string, unknown>) => client.querySecuritiesFilings(args),
    }),
  };
}

/**
 * Creates 100% free, zero-auth BODY Supplement & OTC X-Ray tools for Vercel AI SDK.
 */
export function createBodyVercelTools<TTool = JsonSchemaToolSpec>(
  options: {
    client?: BodyClient;
    wrapTool?: (spec: JsonSchemaToolSpec<any, any>) => TTool;
  } = {}
): Record<string, TTool> {
  const client = options.client ?? new BodyClient();
  const wrap = options.wrapTool ?? ((spec: JsonSchemaToolSpec<any, any>) => spec as unknown as TTool);

  return {
    body_xray_health_ingredient: wrap({
      description:
        'Free ($0.00) clinical, regulatory, and cost-per-mg X-Ray for dietary supplements and OTC drugs across PubMed, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, and NIH DSLD 214,780 labels.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Ingredient or product name (e.g. "Creatine", "NMN").' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: async (args: { query: string }) => client.xrayHealthIngredient(args.query),
    }),

    body_search_dsld_supplements: wrap({
      description:
        'Free ($0.00) search across NIH DSLD 214,780 US dietary supplement product labels.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Supplement brand or active ingredient keyword.' },
          limit: { type: 'number', description: 'Number of labels to return (1..6, default 4).' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: async (args: { query: string; limit?: number }) =>
        client.searchDsldSupplements(args.query, args.limit ?? 4),
    }),

    body_find_jp_otc_generics: wrap({
      description:
        'Free ($0.00) lookup of Japanese OTC active-ingredient generic equivalents against brand-name OTC drugs.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Japanese OTC product or active ingredient name.' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: async (args: { query: string }) => client.findJpOtcGenericEquivalents(args.query),
    }),

    body_trace_caa_oem_plant: wrap({
      description:
        'Free ($0.00) lookup resolving CAA FFC/FOSHU & OEM Plant Codes in Japan to GMP contract factories.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'CAA manufacturing plant sign/code or brand name.' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: async (args: { query: string }) => client.traceCaaSupplementOemPlant(args.query),
    }),
  };
}
