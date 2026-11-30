# STRATA & BODY Framework Integrations

Ready-to-use agent tool wrappers for **STRATA** (`https://strata.andque.com`) and **BODY** (`https://body.andque.com`) across **Vercel AI SDK**, **LangChain (JS/TS & Python)**, and **LlamaIndex (TS & Python)**.

All wrappers build on the zero-dependency SDKs (`@andq/strata` for TypeScript/JavaScript and `strata-jp` for Python) so every request automatically includes explicit `User-Agent` identification and supports zero-auth 1st-floor probes (`$0.00`), NLWeb `/ask`, MCP Streamable HTTP, `X-MCP-API-Key`, and HTTP 402 x402 micro-payments.

## Directory Layout

- `vercel-ai-sdk/index.ts` — `createStrataVercelTools`, `createBodyVercelTools`, and `STRATA_MCP_SERVER_CONFIG` for Vercel AI SDK (`ai` / `@ai-sdk/mcp`).
- `langchain-js/index.ts` — `createStrataLangChainTools`, `createBodyLangChainTools`, and `LANGCHAIN_MCP_SERVERS` for `@langchain/core` / `@langchain/mcp-adapters`.
- `langchain-py/strata_langchain.py` — `create_strata_langchain_tools` and `create_body_langchain_tools` for `langchain-core` / `langgraph`.
- `llamaindex/strata_llamaindex.ts` — `createStrataLlamaIndexTools` and `createBodyLlamaIndexTools` for `llamaindex` (TypeScript).
- `llamaindex/strata_llamaindex.py` — `create_strata_llamaindex_tools` and `create_body_llamaindex_tools` for `llama-index-core` (Python).

## Quick Examples

### Vercel AI SDK (TypeScript)

```ts
import { generateText, jsonSchema, tool } from 'ai';
import { createStrataVercelTools, createBodyVercelTools } from './vercel-ai-sdk/index.js';

const wrapTool = (spec: any) =>
  tool({
    description: spec.description,
    parameters: jsonSchema(spec.inputSchema),
    execute: spec.execute,
  });

const tools = {
  ...createStrataVercelTools({ wrapTool }),
  ...createBodyVercelTools({ wrapTool }),
};
```

### LangChain / LangGraph (Python)

```python
from strata_langchain import create_strata_langchain_tools, create_body_langchain_tools

tools = [
    *create_strata_langchain_tools(),
    *create_body_langchain_tools(),
]
```

### Native Remote MCP (Zero Wrapper Needed)

Any framework with a Streamable HTTP MCP client can also connect directly to:

- STRATA (18 canonical tools): `https://strata.andque.com/mcp`
- BODY (5 free read-only tools): `https://body.andque.com/mcp`

## License

MIT
