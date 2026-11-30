"""LlamaIndex Python ``FunctionTool`` wrappers for STRATA and BODY backed by ``strata-jp``.

If ``llama_index.core`` is installed, ``create_strata_llamaindex_tools`` and
``create_body_llamaindex_tools`` return ``FunctionTool`` instances ready for
``FunctionAgent`` / ``ReActAgent``. Otherwise they return typed Python callables.
"""

from __future__ import annotations

import json
from typing import Any, Callable, List, Optional, cast

from strata_jp import BodyClient, StrataClient, StrataStreamId


def _wrap_function_tool(fn: Callable[..., str]) -> Any:
    try:
        from llama_index.core.tools import FunctionTool  # type: ignore[import-not-found]

        return FunctionTool.from_defaults(fn=fn)
    except ImportError:
        return fn


def create_strata_llamaindex_tools(client: Optional[StrataClient] = None) -> List[Any]:
    """Create STRATA ``FunctionTool`` wrappers for LlamaIndex Python agents."""
    strata = client or StrataClient()

    def strata_probe_corporate_jcn(
        corporate_number: Optional[str] = None,
        domain: Optional[str] = None,
    ) -> str:
        """Zero-auth ($0.00) probe for Japan 13-digit Corporate Number JCN, NTA Qualified Invoice status, JIS X 0401 prefCode, and JIS X 0402 Mod-11 cityCode."""
        return json.dumps(
            strata.probe_corporate_registry(corporate_number, domain=domain),
            ensure_ascii=False,
        )

    def strata_probe_stream_inventory(
        stream_id: str,
        corporate_number: Optional[str] = None,
        query: Optional[str] = None,
    ) -> str:
        """Zero-auth ($0.00) 1st-floor probe across 16 STRATA primary-source streams (FSA EDINET, MLIT Keishin, METI CSCL, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, Zengin Cutoff, JPO Patents, MLIT Reinfolib, e-Stat, KAKENHI, Ekispert)."""
        params = {k: v for k, v in {"corporateNumber": corporate_number, "query": query}.items() if v}
        return json.dumps(
            strata.probe(cast(StrataStreamId, stream_id), params),
            ensure_ascii=False,
        )

    def strata_ask_catalog(query: str) -> str:
        """Zero-auth ($0.00) NLWeb /ask natural-language and JCN resolution across 47 STRATA Japan corporate, financial, regulatory, and geospatial datasets."""
        return json.dumps(strata.ask(query), ensure_ascii=False)

    return [
        _wrap_function_tool(fn)
        for fn in (
            strata_probe_corporate_jcn,
            strata_probe_stream_inventory,
            strata_ask_catalog,
        )
    ]


def create_body_llamaindex_tools(client: Optional[BodyClient] = None) -> List[Any]:
    """Create 100% free, zero-auth BODY Supplement & OTC X-Ray ``FunctionTool`` wrappers for LlamaIndex."""
    body = client or BodyClient()

    def body_xray_health_ingredient(query: str) -> str:
        """Free ($0.00) clinical, regulatory, and cost-per-mg X-Ray across PubMed, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes, and NIH DSLD 214,780 supplement labels."""
        return json.dumps(body.xray_health_ingredient(query), ensure_ascii=False)

    def body_search_dsld_supplements(query: str, limit: int = 4) -> str:
        """Free ($0.00) search across NIH DSLD 214,780 US dietary supplement product labels."""
        return json.dumps(body.search_dsld_supplements(query, limit=limit), ensure_ascii=False)

    def body_trace_caa_oem_plant(query: str) -> str:
        """Free ($0.00) lookup resolving CAA FFC/FOSHU & OEM Plant Codes in Japan to GMP contract factories."""
        return json.dumps(body.trace_caa_supplement_oem_plant(query), ensure_ascii=False)

    return [
        _wrap_function_tool(fn)
        for fn in (
            body_xray_health_ingredient,
            body_search_dsld_supplements,
            body_trace_caa_oem_plant,
        )
    ]
