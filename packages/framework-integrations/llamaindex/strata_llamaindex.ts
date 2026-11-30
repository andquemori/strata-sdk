/**
 * LlamaIndex.TS `FunctionTool` wrappers for STRATA (`https://strata.andque.com`)
 * and BODY (`https://body.andque.com`), backed by `@andq/strata`.
 */

import { BodyClient, StrataClient, type StrataStreamId } from '@andq/strata';

export interface LlamaIndexFunctionToolFactory<TTool = unknown> {
  from: <TArgs>(
    fn: (input: TArgs) => Promise<string> | string,
    metadata: {
      name: string;
      description: string;
      parameters: {
        type: 'object';
        properties: Record<string, unknown>;
        required?: string[];
      };
    }
  ) => TTool;
}

export function createStrataLlamaIndexTools<TTool = unknown>(
  FunctionTool: LlamaIndexFunctionToolFactory<TTool>,
  client: StrataClient = new StrataClient()
): TTool[] {
  return [
    FunctionTool.from(
      async (input: { corporateNumber?: string; domain?: string }) =>
        JSON.stringify(await client.probeCorporateRegistry(input)),
      {
        name: 'strata_probe_corporate_jcn',
        description:
          'Zero-auth ($0.00) lookup for Japan 13-digit Corporate Number JCN, NTA Qualified Invoice status, JIS X 0401 prefCode, and JIS X 0402 Mod-11 cityCode.',
        parameters: {
          type: 'object',
          properties: {
            corporateNumber: { type: 'string', description: '13-digit Japan Corporate Number JCN' },
            domain: { type: 'string', description: 'Corporate domain to resolve to JCN' },
          },
        },
      }
    ),
    FunctionTool.from(
      async (input: { streamId: StrataStreamId; corporateNumber?: string; query?: string }) =>
        JSON.stringify(
          await client.probe(input.streamId, {
            corporateNumber: input.corporateNumber,
            query: input.query,
          })
        ),
      {
        name: 'strata_probe_stream_inventory',
        description:
          'Zero-auth ($0.00) 1st-floor probe across 16 STRATA primary-source streams (FSA EDINET, MLIT Keishin, METI CSCL, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, Zengin Cutoff, JPO Patents, MLIT Reinfolib, e-Stat, KAKENHI, Ekispert).',
        parameters: {
          type: 'object',
          properties: {
            streamId: { type: 'string', description: 'Canonical STRATA stream ID' },
            corporateNumber: { type: 'string', description: 'Optional 13-digit JCN' },
            query: { type: 'string', description: 'Optional keyword, CAS number, or EDINET code' },
          },
          required: ['streamId'],
        },
      }
    ),
    FunctionTool.from(
      async (input: { query: string }) => JSON.stringify(await client.ask(input.query)),
      {
        name: 'strata_ask_catalog',
        description:
          'Zero-auth ($0.00) NLWeb /ask natural-language and JCN resolution across 47 STRATA Japan corporate, financial, regulatory, and geospatial datasets.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Natural-language query or 13-digit JCN' },
          },
          required: ['query'],
        },
      }
    ),
  ];
}

export function createBodyLlamaIndexTools<TTool = unknown>(
  FunctionTool: LlamaIndexFunctionToolFactory<TTool>,
  client: BodyClient = new BodyClient()
): TTool[] {
  return [
    FunctionTool.from(
      async (input: { query: string }) => JSON.stringify(await client.xrayHealthIngredient(input.query)),
      {
        name: 'body_xray_health_ingredient',
        description:
          'Free ($0.00) clinical, regulatory, and cost-per-mg X-Ray across PubMed, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, and NIH DSLD 214,780 supplement labels.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Supplement ingredient or OTC product name' },
          },
          required: ['query'],
        },
      }
    ),
    FunctionTool.from(
      async (input: { query: string; limit?: number }) =>
        JSON.stringify(await client.searchDsldSupplements(input.query, input.limit ?? 4)),
      {
        name: 'body_search_dsld_supplements',
        description: 'Free ($0.00) search across NIH DSLD 214,780 US dietary supplement labels.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Supplement brand or active ingredient' },
            limit: { type: 'number', description: 'Results limit (1..6)' },
          },
          required: ['query'],
        },
      }
    ),
  ];
}
