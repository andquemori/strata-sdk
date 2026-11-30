# STRATA & BODY Official SDKs (`andquemori/strata-sdk`)

Official zero-dependency TypeScript/JavaScript (`@andq/strata`) and Python (`strata-jp`) SDKs plus AI agent framework wrappers for **STRATA** (`https://strata.andque.com`) and **BODY** (`https://body.andque.com`).

## Packages in This Repository

| Package | Registry | Runtime Dependencies | Description |
| :--- | :--- | :--- | :--- |
| [`packages/strata-sdk-js`](./packages/strata-sdk-js) | npm: `@andq/strata` | `0` (Web Fetch; Node 18+, Workers, Deno, Bun, Edge) | `StrataClient` & `BodyClient` with ESM + CJS + `.d.ts`, SSE `/ask`, MCP JSON-RPC, `X-MCP-API-Key`, and `@x402/fetch` custom `fetch` support |
| [`packages/strata-sdk-py`](./packages/strata-sdk-py) | PyPI: `strata-jp` | `0` (`urllib.request`; Python 3.9+, PEP 561 `py.typed`) | `StrataClient` & `BodyClient` with explicit `User-Agent`, SSE generator, MCP JSON-RPC, `X-MCP-API-Key`, and `x402_signer` hook |
| [`packages/framework-integrations`](./packages/framework-integrations) | Source / Copy-Ready | Peer SDKs | Ready-to-use tool wrappers for **Vercel AI SDK**, **LangChain (JS & Python)**, and **LlamaIndex (TS & Python)** |

## Primary-Source Registry Coverage

- **STRATA (`https://strata.andque.com`) — 16 Canonical Streams, 18 MCP Tools, 33 Sub-Layers**:
  - Japan 13-digit Corporate Number JCN (5.7M entities), NTA Qualified Invoice (T+13 digits), GLEIF LEI, OFAC sanctions, Unified Ministerial Procurement Qualifications (`A`-`D`), FSA EDINET filings & Going Concern flags, Zengin Cutoff bank/biller direct-debit schedules, MLIT Keishin contractor financials, METI CSCL chemicals, MHLW Standards (food additives, cosmetics, JP18, JSQI 2021, quasi-drugs, elderly care & CFA childcare JCNs), CAA FFC/FOSHU & OEM Plant Codes, IAB ads.txt JCN / `sellers.json` corporate publisher map, ISA Specified Skilled Worker support orgs, JPO Patents & Trademarks, MLIT Reinfolib real estate transactions, Ekispert rail transit isochrones, e-Stat macro indicators, KAKENHI academic grants, NIED J-SHIS seismic hazards, district court foreclosures, CISA KEV advisories, ATS jobs, Google search trends, ANSR golf club physics, and TCG collectibles pricing.
- **BODY (`https://body.andque.com`) — 5 Public Free Read-Only MCP Tools**:
  - Clinical, regulatory, and cost-per-mg X-Ray across **NIH DSLD 214,780** US dietary supplement labels, **CAA FFC/FOSHU & OEM Plant Codes** in Japan, Japanese OTC generic active-ingredient equivalents, PubMed RCT evidence tiers, and FDA/MHLW safety alerts.

## Quick Start

### TypeScript / JavaScript

```bash
npm install @andq/strata
```

```ts
import { StrataClient, BodyClient } from '@andq/strata';

const strata = new StrataClient();
const probe = await strata.probeCorporateRegistry({ corporateNumber: '6010001269339' });

const body = new BodyClient();
const dsld = await body.searchDsldSupplements('Magnesium Glycinate', 3);
```

### Python

```bash
pip install strata-jp
```

```python
from strata_jp import StrataClient, BodyClient

strata = StrataClient()
probe = strata.probe_corporate_registry("6010001269339")

body = BodyClient()
dsld = body.search_dsld_supplements("Magnesium Glycinate", limit=3)
```

### Agent Skills (`claude-code`, `cursor`, `windsurf`, `cline`)

```bash
npx skills add andquemori/strata-skills
```

## Links

- STRATA Platform & Catalog: https://strata.andque.com
- STRATA OpenAPI 3.1: https://strata.andque.com/openapi.json
- STRATA Full Agent Docs: https://strata.andque.com/llms-full.txt
- BODY Supplement X-Ray: https://body.andque.com
- Agent Skills Repository: https://github.com/andquemori/strata-skills
- Support: https://strata.andque.com/support
- License: MIT
