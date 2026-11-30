/**
 * LangChain.js / LangGraph.js tool builders for STRATA (`https://strata.andque.com`)
 * and BODY (`https://body.andque.com`), backed by `@andq/strata`.
 *
 * Accepts `DynamicStructuredTool` (from `@langchain/core/tools`) and `z` (from `zod`)
 * via dependency injection so this module stays compatible across LangChain.js v0.3+ / v1.x.
 */

import { BodyClient, StrataClient, type StrataStreamId } from '@andq/strata';

export interface LangChainToolConstructor<TTool = unknown> {
  new (fields: {
    name: string;
    description: string;
    schema: unknown;
    func: (input: any) => Promise<string>;
  }): TTool;
}

export interface ZodLike {
  object: (shape: Record<string, any>) => any;
  string: () => any;
  number: () => any;
}

/**
 * MultiServerMCPClient configuration for `@langchain/mcp-adapters`.
 */
export const LANGCHAIN_MCP_SERVERS = {
  strata: {
    transport: 'http' as const,
    url: 'https://strata.andque.com/mcp',
  },
  body: {
    transport: 'http' as const,
    url: 'https://body.andque.com/mcp',
  },
};

export function createStrataLangChainTools<TTool = unknown>(
  DynamicStructuredTool: LangChainToolConstructor<TTool>,
  z: ZodLike,
  client: StrataClient = new StrataClient()
): TTool[] {
  return [
    new DynamicStructuredTool({
      name: 'strata_probe_corporate_jcn',
      description:
        'Zero-auth ($0.00) probe for Japan 13-digit Corporate Number JCN, NTA Qualified Invoice status, JIS X 0401 prefCode, and JIS X 0402 Mod-11 cityCode.',
      schema: z.object({
        corporateNumber: z.string().optional().describe('13-digit Japan Corporate Number JCN'),
        domain: z.string().optional().describe('Corporate domain to resolve to JCN'),
      }),
      func: async (input: { corporateNumber?: string; domain?: string }) =>
        JSON.stringify(await client.probeCorporateRegistry(input)),
    }),
    new DynamicStructuredTool({
      name: 'strata_probe_stream_inventory',
      description:
        'Zero-auth ($0.00) 1st-floor inventory probe across 16 STRATA streams (FSA EDINET, MLIT Keishin, METI CSCL, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, Zengin Cutoff, JPO Patents, MLIT Reinfolib, e-Stat, KAKENHI, Ekispert).',
      schema: z.object({
        streamId: z.string().describe('Canonical STRATA stream ID'),
        corporateNumber: z.string().optional().describe('Optional 13-digit JCN'),
        query: z.string().optional().describe('Optional keyword, CAS number, or EDINET code'),
      }),
      func: async (input: { streamId: StrataStreamId; corporateNumber?: string; query?: string }) =>
        JSON.stringify(
          await client.probe(input.streamId, {
            corporateNumber: input.corporateNumber,
            query: input.query,
          })
        ),
    }),
    new DynamicStructuredTool({
      name: 'strata_ask_catalog',
      description:
        'Zero-auth ($0.00) NLWeb /ask query across 47 STRATA Japan corporate, financial, regulatory, and geospatial datasets.',
      schema: z.object({
        query: z.string().describe('Natural-language question or 13-digit JCN'),
      }),
      func: async (input: { query: string }) => JSON.stringify(await client.ask(input.query)),
    }),
    new DynamicStructuredTool({
      name: 'strata_query_corporate_registry',
      description:
        'Paid 2nd-floor query for Japan Corporate Clean Stratigraphy DB (JCN, NTA Qualified Invoice, GLEIF LEI, OFAC, Gov Qualifications A-D, FSA EDINET Going Concern).',
      schema: z.object({
        corporateNumber: z.string().optional().describe('13-digit Japan Corporate Number JCN'),
        domain: z.string().optional().describe('Corporate website domain'),
        mode: z.string().optional().describe('lookup, screen, gleif_lei, ofac_sanctions, gov_qualification, edinet_gc_amendments'),
      }),
      func: async (input: Record<string, unknown>) =>
        JSON.stringify(await client.queryCorporateRegistry(input)),
    }),
  ];
}

export function createBodyLangChainTools<TTool = unknown>(
  DynamicStructuredTool: LangChainToolConstructor<TTool>,
  z: ZodLike,
  client: BodyClient = new BodyClient()
): TTool[] {
  return [
    new DynamicStructuredTool({
      name: 'body_xray_health_ingredient',
      description:
        'Free ($0.00) clinical, regulatory, and cost-per-mg X-Ray across PubMed, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, and NIH DSLD 214,780 supplement labels.',
      schema: z.object({
        query: z.string().describe('Supplement ingredient or OTC product name'),
      }),
      func: async (input: { query: string }) =>
        JSON.stringify(await client.xrayHealthIngredient(input.query)),
    }),
    new DynamicStructuredTool({
      name: 'body_search_dsld_supplements',
      description: 'Free ($0.00) search across NIH DSLD 214,780 US dietary supplement labels.',
      schema: z.object({
        query: z.string().describe('Supplement brand or active ingredient'),
        limit: z.number().optional().describe('Results limit (1..6)'),
      }),
      func: async (input: { query: string; limit?: number }) =>
        JSON.stringify(await client.searchDsldSupplements(input.query, input.limit ?? 4)),
    }),
    new DynamicStructuredTool({
      name: 'body_trace_caa_oem_plant',
      description: 'Free ($0.00) trace of CAA FFC/FOSHU & OEM Plant Codes in Japan to GMP contract manufacturers.',
      schema: z.object({
        query: z.string().describe('CAA manufacturing plant code or brand name'),
      }),
      func: async (input: { query: string }) =>
        JSON.stringify(await client.traceCaaSupplementOemPlant(input.query)),
    }),
  ];
}
