# `@andq/strata` — Official TypeScript / JavaScript SDK

Zero-dependency TypeScript and JavaScript SDK for **STRATA** (`https://strata.andque.com`) and **BODY** (`https://body.andque.com`) by **andQ Inc.** (`Corporate Number: 6010001269339`).

Works across Node.js 18+, Cloudflare Workers, Deno, Bun, and Vercel Edge using standard Web `fetch` and `ReadableStream`.

## Key Features

- **Zero Runtime Dependencies**: Lightweight dual ESM (`.mjs`) + CommonJS (`.cjs`) + strict TypeScript declarations (`.d.ts`).
- **Edge-Safe User-Agent**: Automatically sends `User-Agent: andq-strata-sdk-js/1.0.0` so edge Browser Integrity Checks never block automated agents.
- **Zero-Auth Free Probes (`$0.00`)**: Inspect real 1-record previews (`freeSamplePreview`), J-LIS 2-digit `prefCode` & 6-digit `cityCode`, SHA-256 digests, and Sigstore Rekor TAPP timestamp seals with zero API keys.
- **NLWeb `/ask` + Server-Sent Events**: Natural-language query resolution and `AsyncGenerator` SSE streaming on both `strata.andque.com` and `body.andque.com`.
- **Native MCP JSON-RPC 2.0**: Call `listTools()` and `callTool()` directly against `/mcp`.
- **Plug-and-Play x402 Micro-Billing**: Inject a custom `fetch` (such as `wrapFetchWithPayment` from `@x402/fetch`) for automatic per-call HTTP 402 settlement (`$0.004–$0.008 USD`, settle-on-success only).

## Covered Registries

- **STRATA (`https://strata.andque.com`)**: Japan 13-digit Corporate Number JCN (5,858,407 entities), NTA Qualified Invoice (2,475,488 issuers), FSA EDINET securities disclosures & Going Concern flags, MLIT Keishin construction financial scores, Unified Government Qualification (62,630 suppliers), METI CSCL chemical registry, MHLW Standards (JP18, JSQI 2021, Cosmetics, Quasi-Drugs, 7,715 Hospitals), CAA FFC/FOSHU & OEM Plant Codes (11,638 functional food filings & 10,265 OEM plant mappings), IAB ads.txt JCN & `sellers.json` verified publisher directory (802 corporate domains), Zengin Cutoff & biller direct debit schedules (1,181 institutions), JPO Patents, MLIT Reinfolib & Supreme Court BIT foreclosures, e-Stat, KAKENHI, and Ekispert station seismic hazards.
- **BODY (`https://body.andque.com`)**: 6-module primary-source supplement & OTC ingredient X-Ray across NIH DSLD 214,780 U.S. dietary supplement labels, MHLW JP18/Quasi-Drug standards, CAA FFC/FOSHU & OEM Plant Codes, FSA EDINET D2C benchmarks, PubMed human RCTs, openFDA CAERS/recalls, and California Prop 65 heavy metal limits.

## Installation

```bash
npm install @andq/strata
```

## Quick Start

### 1. Zero-Auth `$0.00` Probe & NLWeb `/ask` (STRATA)

```ts
import { StrataClient } from '@andq/strata';

const strata = new StrataClient();

// 1) Zero-auth $0.00 probe by Japan 13-digit Corporate Number (JCN)
const probe = await strata.probeCorporateRegistry({
  corporateNumber: '6010001269339',
});
console.log(probe.recordExists, probe.prefCode, probe.cityCode); // true, "13", "131016"

// 2) Natural-language /ask resolution + SSE stream
for await (const frame of strata.askStream('大林組 経審')) {
  console.log(frame.event, frame.data);
}

// 3) List all 18 canonical MCP tools ($0.00, no API key required)
const tools = await strata.listTools();
console.log(tools.map((t) => t.name));
```

### 2. Paid 2nd-Floor Queries (MCP API Key or Automatic x402)

```ts
import { StrataClient } from '@andq/strata';

// Option A: Pre-authorized MCP API key (X-MCP-API-Key)
const strataWithKey = new StrataClient({
  apiKey: process.env.STRATA_MCP_API_KEY,
});
const res = await strataWithKey.queryCorporateRegistry({
  mode: 'lookup',
  corporateNumber: '6010001269339',
});

// Option B: Automatic HTTP 402 micro-payment via @x402/fetch
// import { wrapFetchWithPayment } from '@x402/fetch';
// const strataX402 = new StrataClient({ fetch: wrapFetchWithPayment(fetch, x402Client) });
// const kyb = await strataX402.queryCorporateRegistry({ corporateNumber: '6010001269339' });
```

### 3. Supplement & OTC Primary-Source X-Ray (`BodyClient`, 100% Free Public Read-Only)

```ts
import { BodyClient } from '@andq/strata';

const body = new BodyClient();

// Full 6-module ingredient X-Ray via NLWeb /ask
const nmn = await body.ask('NMN');
console.log(nmn.answer);

// Search NIH DSLD 214,780 U.S. dietary supplement labels via MCP
const dsld = await body.searchDsldSupplements('Magnesium Glycinate', 3);
console.log(dsld);
```

## Documentation & Legal

- STRATA Storefront & Docs: https://strata.andque.com / https://strata.andque.com/llms.txt
- BODY Supplement X-Ray: https://body.andque.com / https://body.andque.com/llms.txt
- Privacy Policy: https://strata.andque.com/privacy
- Terms of Service: https://strata.andque.com/terms
- Support: https://strata.andque.com/support

## License

MIT
