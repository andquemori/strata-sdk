"""Zero-dependency HTTP, SSE, MCP JSON-RPC, and x402 clients for STRATA and BODY.

Uses only the Python standard library (``urllib.request``) and always sends
``User-Agent: strata-jp-python-sdk/1.0.0`` so Cloudflare Browser Integrity Check
never blocks requests with HTTP 403.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import (
    Any,
    Callable,
    Dict,
    Iterator,
    List,
    Literal,
    Mapping,
    Optional,
    Sequence,
    Union,
    cast,
)

from .types import (
    BodyAskResponse,
    BodyMcpToolName,
    McpToolDefinition,
    SseEventFrame,
    StrataAskResponse,
    StrataCanonicalToolName,
    StrataProbeResponse,
    StrataStreamId,
    StrataStreamResponse,
    StrataSubLayer,
)

DEFAULT_STRATA_BASE_URL = "https://strata.andque.com"
DEFAULT_BODY_BASE_URL = "https://body.andque.com"
DEFAULT_USER_AGENT = "strata-jp-python-sdk/1.0.0"

X402SignerCallback = Callable[["StrataApiError", urllib.request.Request], Mapping[str, str]]


class StrataApiError(Exception):
    """Structured HTTP or JSON-RPC error returned by STRATA or BODY endpoints.

    When a 2nd-floor paid endpoint returns HTTP 402 Payment Required, ``status``
    is ``402`` and ``payment_required_header`` contains the x402 v2 challenge.

    Attributes:
        status: HTTP status code (e.g. ``402``, ``404``, ``422``).
        url: Request URL that produced the error.
        body: Parsed JSON dictionary or raw text body.
        payment_required_header: Value of the ``PAYMENT-REQUIRED`` response header, if present.
        checkout_url: Direct checkout URL extracted from a 402 response body, if present.
        free_probe_url: Zero-cost ``/gate/probe/...`` alternative URL, if present.
    """

    def __init__(
        self,
        message: str,
        *,
        status: int,
        url: str,
        body: Any = None,
        payment_required_header: Optional[str] = None,
        checkout_url: Optional[str] = None,
        free_probe_url: Optional[str] = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.url = url
        self.body = body
        self.payment_required_header = payment_required_header
        self.checkout_url = checkout_url
        self.free_probe_url = free_probe_url


def _encode_query_params(params: Optional[Mapping[str, Any]]) -> str:
    if not params:
        return ""
    pairs: List[tuple[str, str]] = []
    for key, value in params.items():
        if value is None:
            continue
        if isinstance(value, bool):
            pairs.append((key, "true" if value else "false"))
        elif isinstance(value, (list, tuple)):
            if len(value) > 0:
                pairs.append((key, ",".join(str(item) for item in value)))
        else:
            pairs.append((key, str(value)))
    return urllib.parse.urlencode(pairs)


def _strip_none(mapping: Mapping[str, Any]) -> Dict[str, Any]:
    return {k: v for k, v in mapping.items() if v is not None}


def _parse_json_or_text(raw_bytes: bytes) -> Any:
    text = raw_bytes.decode("utf-8", errors="replace")
    stripped = text.strip()
    if not stripped:
        return None
    try:
        return json.loads(stripped)
    except json.JSONDecodeError:
        return text


def _iter_sse_frames(stream: Any) -> Iterator[SseEventFrame]:
    event_name = "message"
    data_lines: List[str] = []

    def _flush() -> Optional[SseEventFrame]:
        nonlocal event_name, data_lines
        if not data_lines:
            event_name = "message"
            return None
        raw_data = "\n".join(data_lines)
        parsed: Any = raw_data
        if raw_data != "[DONE]":
            try:
                parsed = json.loads(raw_data)
            except json.JSONDecodeError:
                parsed = raw_data
        frame: SseEventFrame = {
            "event": event_name,
            "raw_data": raw_data,
            "data": parsed,
        }
        event_name = "message"
        data_lines = []
        return frame

    for raw_line in stream:
        line = (
            raw_line.decode("utf-8", errors="replace")
            if isinstance(raw_line, (bytes, bytearray))
            else str(raw_line)
        )
        line = line.rstrip("\r\n")
        if line == "":
            flushed = _flush()
            if flushed is not None:
                yield flushed
            continue
        if line.startswith(":"):
            continue
        if line.startswith("event:"):
            event_name = line[len("event:") :].strip() or "message"
        elif line.startswith("data:"):
            data_lines.append(line[len("data:") :].lstrip(" "))

    tail = _flush()
    if tail is not None:
        yield tail


class _BaseHttpClient:
    """Shared zero-dependency ``urllib.request`` transport with explicit User-Agent."""

    def __init__(
        self,
        *,
        base_url: str,
        user_agent: str = DEFAULT_USER_AGENT,
        timeout: float = 30.0,
        default_headers: Optional[Mapping[str, str]] = None,
        opener: Optional[urllib.request.OpenerDirector] = None,
        x402_signer: Optional[X402SignerCallback] = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout = timeout
        self.default_headers: Dict[str, str] = dict(default_headers or {})
        self._opener = opener or urllib.request.build_opener()
        self._x402_signer = x402_signer
        self._rpc_id = 0

    def _build_url(self, path: str, query: Optional[Mapping[str, Any]] = None) -> str:
        full = path if path.startswith(("http://", "https://")) else f"{self.base_url}/{path.lstrip('/')}"
        encoded = _encode_query_params(query)
        if not encoded:
            return full
        sep = "&" if "?" in full else "?"
        return f"{full}{sep}{encoded}"

    def _build_headers(self, extra: Optional[Mapping[str, str]] = None) -> Dict[str, str]:
        headers: Dict[str, str] = {
            "User-Agent": self.user_agent,
            "Accept": "application/json",
        }
        headers.update(self.default_headers)
        if extra:
            headers.update(extra)
        if not any(k.lower() == "user-agent" for k in headers):
            headers["User-Agent"] = self.user_agent
        return headers

    def _raise_http_error(self, exc: urllib.error.HTTPError, url: str) -> StrataApiError:
        raw = b""
        try:
            raw = exc.read()
        except Exception:
            raw = b""
        parsed = _parse_json_or_text(raw)
        payment_hdr = exc.headers.get("PAYMENT-REQUIRED") if exc.headers else None
        checkout_url: Optional[str] = None
        free_probe_url: Optional[str] = None
        detail = f"HTTP {exc.code} for {url}"
        if isinstance(parsed, dict):
            msg = parsed.get("message") or parsed.get("error")
            if isinstance(msg, str) and msg:
                detail = msg
            if isinstance(parsed.get("checkoutUrl"), str):
                checkout_url = parsed["checkoutUrl"]
            if isinstance(parsed.get("freeProbeEndpoint"), str):
                free_probe_url = parsed["freeProbeEndpoint"]
        return StrataApiError(
            detail,
            status=int(exc.code),
            url=url,
            body=parsed,
            payment_required_header=payment_hdr,
            checkout_url=checkout_url,
            free_probe_url=free_probe_url,
        )

    def _request_json(
        self,
        path: str,
        *,
        method: str = "GET",
        query: Optional[Mapping[str, Any]] = None,
        json_body: Any = None,
        headers: Optional[Mapping[str, str]] = None,
    ) -> Any:
        url = self._build_url(path, query)
        merged_headers = self._build_headers(headers)
        data_bytes: Optional[bytes] = None
        if json_body is not None:
            data_bytes = json.dumps(json_body).encode("utf-8")
            merged_headers.setdefault("Content-Type", "application/json")

        req = urllib.request.Request(url, data=data_bytes, headers=merged_headers, method=method)
        try:
            with self._opener.open(req, timeout=self.timeout) as resp:
                return _parse_json_or_text(resp.read())
        except urllib.error.HTTPError as exc:
            api_err = self._raise_http_error(exc, url)
            if api_err.status == 402 and self._x402_signer is not None:
                signed_headers = dict(merged_headers)
                signed_headers.update(self._x402_signer(api_err, req))
                retry_req = urllib.request.Request(
                    url, data=data_bytes, headers=signed_headers, method=method
                )
                try:
                    with self._opener.open(retry_req, timeout=self.timeout) as retry_resp:
                        return _parse_json_or_text(retry_resp.read())
                except urllib.error.HTTPError as retry_exc:
                    raise self._raise_http_error(retry_exc, url) from retry_exc
            raise api_err from exc

    def _request_sse(
        self,
        path: str,
        *,
        query: Optional[Mapping[str, Any]] = None,
        headers: Optional[Mapping[str, str]] = None,
    ) -> Iterator[SseEventFrame]:
        url = self._build_url(path, query)
        merged_headers = self._build_headers({"Accept": "text/event-stream", **(headers or {})})
        req = urllib.request.Request(url, headers=merged_headers, method="GET")
        try:
            resp = self._opener.open(req, timeout=self.timeout)
        except urllib.error.HTTPError as exc:
            raise self._raise_http_error(exc, url) from exc

        def _gen() -> Iterator[SseEventFrame]:
            try:
                yield from _iter_sse_frames(resp)
            finally:
                resp.close()

        return _gen()

    def _rpc_call(
        self,
        mcp_path: str,
        rpc_method: str,
        rpc_params: Mapping[str, Any],
        *,
        headers: Optional[Mapping[str, str]] = None,
    ) -> Any:
        self._rpc_id += 1
        payload = {
            "jsonrpc": "2.0",
            "id": self._rpc_id,
            "method": rpc_method,
            "params": dict(rpc_params),
        }
        envelope = self._request_json(mcp_path, method="POST", json_body=payload, headers=headers)
        if not isinstance(envelope, dict):
            raise StrataApiError(
                f"Invalid JSON-RPC response from {mcp_path}",
                status=502,
                url=self._build_url(mcp_path),
                body=envelope,
            )
        if "error" in envelope and envelope["error"]:
            err_obj = envelope["error"]
            msg = err_obj.get("message", "MCP JSON-RPC error") if isinstance(err_obj, dict) else str(err_obj)
            raise StrataApiError(
                msg,
                status=400,
                url=self._build_url(mcp_path),
                body=envelope,
            )
        return envelope.get("result")


class StrataClient(_BaseHttpClient):
    """Zero-dependency Python client for STRATA (``https://strata.andque.com``).

    Provides unified access to all 16 canonical Japan & global primary-source
    data streams, 33 specialized regulatory sub-layers, 18 MCP tools, NLWeb
    ``/ask`` (JSON & SSE), zero-auth ``/gate/probe/:streamId``, and x402
    pay-per-request ``/gate/x402/:streamId`` endpoints covering:
    Japan 13-digit Corporate Number JCN, NTA Qualified Invoice, FSA EDINET,
    MLIT Keishin, METI CSCL, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes,
    IAB ads.txt JCN, Zengin Cutoff, JPO Patents, MLIT Reinfolib, e-Stat,
    KAKENHI, and Ekispert.

    Args:
        base_url: Base origin URL. Defaults to ``"https://strata.andque.com"``.
        api_key: Optional MCP API key sent as ``X-MCP-API-Key`` for paid 2nd-floor calls.
        user_agent: Explicit HTTP ``User-Agent`` header. Defaults to ``"strata-jp-python-sdk/1.0.0"``.
        timeout: Per-request socket timeout in seconds. Defaults to ``30.0``.
        default_headers: Additional static HTTP headers included on every request.
        opener: Optional custom ``urllib.request.OpenerDirector``.
        x402_signer: Optional callback ``(err, request) -> dict`` that signs HTTP 402
            ``PAYMENT-REQUIRED`` challenges and returns ``{"PAYMENT-SIGNATURE": ...}``
            for automatic retry.
    """

    def __init__(
        self,
        *,
        base_url: str = DEFAULT_STRATA_BASE_URL,
        api_key: Optional[str] = None,
        user_agent: str = DEFAULT_USER_AGENT,
        timeout: float = 30.0,
        default_headers: Optional[Mapping[str, str]] = None,
        opener: Optional[urllib.request.OpenerDirector] = None,
        x402_signer: Optional[X402SignerCallback] = None,
    ) -> None:
        super().__init__(
            base_url=base_url,
            user_agent=user_agent,
            timeout=timeout,
            default_headers=default_headers,
            opener=opener,
            x402_signer=x402_signer,
        )
        self.api_key = api_key

    def _auth_headers(self, extra: Optional[Mapping[str, str]] = None) -> Dict[str, str]:
        out: Dict[str, str] = {}
        if self.api_key:
            out["X-MCP-API-Key"] = self.api_key
        if extra:
            out.update(extra)
        return out

    def get_catalog(self) -> Dict[str, Any]:
        """Fetch the public STRATA stream catalog (``GET /v1/catalog``, $0.00, zero auth).

        Returns:
            Dictionary describing all 16 canonical streams, pricing, and endpoints.
        """
        return cast(Dict[str, Any], self._request_json("/v1/catalog"))

    def probe(
        self,
        stream_id: StrataStreamId,
        params: Optional[Mapping[str, Any]] = None,
    ) -> StrataProbeResponse:
        """Execute a zero-auth $0.00 1st-floor inventory probe (``GET /gate/probe/{stream_id}``).

        Verifies record existence, freshness, Sigstore Rekor TAPP seal status,
        JIS X 0401 ``prefCode`` & JIS X 0402 Mod-11 ``cityCode``, and live sample
        records without an API key or payment.

        Args:
            stream_id: Canonical STRATA stream identifier (e.g. ``"jp-entity-reputation"``).
            params: Query parameters such as ``{"corporateNumber": "6010001269339"}``.

        Returns:
            Parsed ``StrataProbeResponse`` dictionary.
        """
        return cast(StrataProbeResponse, self._request_json(f"/gate/probe/{stream_id}", query=params))

    def ask(self, query: str, *, method: Literal["GET", "POST"] = "GET") -> StrataAskResponse:
        """Query the zero-auth NLWeb ``/ask`` natural-language & JCN resolution endpoint.

        Automatically extracts a Japan 13-digit Corporate Number JCN (Mod-9 verified)
        or routes regulatory keywords across 47 cataloged datasets and returns a
        live 1st-floor sample preview.

        Args:
            query: Natural-language question, corporate name, or 13-digit JCN.
            method: HTTP method (``"GET"`` or ``"POST"``). Defaults to ``"GET"``.

        Returns:
            Parsed ``StrataAskResponse`` dictionary containing ``resolution`` and ``liveSample``.
        """
        if method == "POST":
            return cast(
                StrataAskResponse,
                self._request_json("/ask", method="POST", json_body={"query": query, "stream": False}),
            )
        return cast(StrataAskResponse, self._request_json("/ask", query={"q": query}))

    def ask_stream(self, query: str) -> Iterator[SseEventFrame]:
        """Stream Server-Sent Events (``metadata``, ``result``, ``done``) from ``/ask``.

        Args:
            query: Natural-language question, corporate name, or 13-digit JCN.

        Yields:
            ``SseEventFrame`` dictionaries with ``event``, ``raw_data``, and parsed ``data``.
        """
        return self._request_sse("/ask", query={"q": query, "stream": True})

    def list_mcp_tools(
        self,
        *,
        profile: Literal["canonical", "full"] = "canonical",
    ) -> List[McpToolDefinition]:
        """List MCP tools exposed at ``POST /mcp`` via JSON-RPC ``tools/list`` ($0.00, zero auth).

        Args:
            profile: ``"canonical"`` (default 18 tools, < 30 KB payload) or ``"full"`` (extended sub-layer aliases).

        Returns:
            List of ``McpToolDefinition`` tool schemas.
        """
        mcp_path = "/mcp?profile=full" if profile == "full" else "/mcp"
        result = self._rpc_call(mcp_path, "tools/list", {}, headers=self._auth_headers())
        tools = result.get("tools", []) if isinstance(result, dict) else []
        return cast(List[McpToolDefinition], tools)

    def call_mcp_tool(
        self,
        name: Union[StrataCanonicalToolName, str],
        arguments: Optional[Mapping[str, Any]] = None,
    ) -> Any:
        """Invoke any MCP tool at ``POST /mcp`` via JSON-RPC ``tools/call``.

        ``list_data_streams`` and ``probe_stream_inventory`` are 100% free ($0.00, zero auth).
        The 16 ``query_*`` 2nd-floor tools require ``api_key`` (``X-MCP-API-Key``).

        Args:
            name: MCP tool name (e.g. ``"probe_stream_inventory"`` or ``"query_corporate_registry"``).
            arguments: Tool input dictionary matching the tool's ``inputSchema``.

        Returns:
            Parsed JSON payload from ``structuredContent`` or ``content[0].text``.
        """
        result = self._rpc_call(
            "/mcp",
            "tools/call",
            {"name": name, "arguments": dict(arguments or {})},
            headers=self._auth_headers(),
        )
        if not isinstance(result, dict):
            return result
        is_error = bool(result.get("isError"))
        structured = result.get("structuredContent")
        parsed_text: Any = None
        content_list = result.get("content")
        if isinstance(content_list, list) and content_list:
            first_text = content_list[0].get("text") if isinstance(content_list[0], dict) else None
            if isinstance(first_text, str):
                try:
                    parsed_text = json.loads(first_text)
                except json.JSONDecodeError:
                    parsed_text = first_text

        payload = structured if structured is not None else parsed_text
        if is_error:
            msg = (
                payload.get("message") or payload.get("error")
                if isinstance(payload, dict)
                else str(payload or f"MCP tool {name} returned isError=True")
            )
            status = 402 if isinstance(payload, dict) and payload.get("paymentRequired") else 400
            raise StrataApiError(str(msg), status=status, url=self._build_url("/mcp"), body=payload)
        return payload

    def query_x402(
        self,
        stream_id: StrataStreamId,
        params: Optional[Mapping[str, Any]] = None,
        *,
        method: Literal["GET", "POST"] = "GET",
        payment_headers: Optional[Mapping[str, str]] = None,
    ) -> StrataStreamResponse:
        """Query a 2nd-floor paid x402 endpoint (``/gate/x402/{stream_id}``).

        Without ``payment_headers``, ``api_key``, or ``x402_signer``, raises ``StrataApiError``
        with ``status == 402`` and ``payment_required_header`` containing the x402 v2 challenge.

        Args:
            stream_id: Canonical STRATA stream identifier.
            params: Stream query parameters.
            method: ``"GET"`` or ``"POST"``. Defaults to ``"GET"``.
            payment_headers: Optional x402 ``{"PAYMENT-SIGNATURE": ...}`` headers.

        Returns:
            Parsed ``StrataStreamResponse`` dictionary.
        """
        hdrs = self._auth_headers(payment_headers)
        if method == "POST":
            return cast(
                StrataStreamResponse,
                self._request_json(f"/gate/x402/{stream_id}", method="POST", json_body=dict(params or {}), headers=hdrs),
            )
        return cast(
            StrataStreamResponse,
            self._request_json(f"/gate/x402/{stream_id}", query=params, headers=hdrs),
        )

    def _execute_stream(
        self,
        tool_name: StrataCanonicalToolName,
        stream_id: StrataStreamId,
        params: Mapping[str, Any],
    ) -> StrataStreamResponse:
        cleaned = _strip_none(params)
        if self.api_key:
            return cast(StrataStreamResponse, self.call_mcp_tool(tool_name, cleaned))
        return self.query_x402(stream_id, cleaned, method="GET")

    def probe_corporate_registry(
        self,
        corporate_number: Optional[str] = None,
        *,
        domain: Optional[str] = None,
        **extra_params: Any,
    ) -> StrataProbeResponse:
        """Zero-auth $0.00 probe for Japan 13-digit Corporate Number JCN & NTA Qualified Invoice status.

        Args:
            corporate_number: 13-digit Japan Corporate Number (JCN), e.g. ``"6010001269339"``.
            domain: Corporate website domain to resolve to JCN.
            **extra_params: Additional ``jp-entity-reputation`` probe parameters.

        Returns:
            ``StrataProbeResponse`` with ``prefCode``, ``cityCode``, and ``corporateDossier``.
        """
        q = _strip_none({"corporateNumber": corporate_number, "domain": domain, **extra_params})
        return self.probe("jp-entity-reputation", q)

    def query_corporate_registry(
        self,
        *,
        corporate_number: Optional[str] = None,
        corporate_numbers: Optional[Sequence[str]] = None,
        domain: Optional[str] = None,
        domains: Optional[Sequence[str]] = None,
        mode: Optional[str] = None,
        lei: Optional[str] = None,
        qualification_grade: Optional[Literal["A", "B", "C", "D"]] = None,
        edinet_code: Optional[str] = None,
        going_concern_only: Optional[bool] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Japan Corporate Clean Stratigraphy DB (``jp-entity-reputation`` / ``query_corporate_registry``).

        Cross-links Japan 13-digit Corporate Number JCN (5.7M entities), NTA Qualified Invoice
        (T+13 digits), virtual-office & co-location density, GLEIF LEI, OFAC SDN sanctions,
        government unified supplier qualifications (Grades A/B/C/D), and FSA EDINET Going Concern
        & statutory filing amendments.

        Args:
            corporate_number: Single 13-digit Japan Corporate Number JCN.
            corporate_numbers: Batch list of 13-digit JCNs.
            domain: Corporate domain to resolve to JCN.
            domains: Batch list of domains.
            mode: Lookup mode (``"lookup"``, ``"batch"``, ``"screen"``, ``"gleif_lei"``, ``"ofac_sanctions"``, ``"gov_qualification"``, ``"edinet_gc_amendments"``).
            lei: 20-character GLEIF Legal Entity Identifier.
            qualification_grade: Unified ministerial procurement grade (``"A"``..``"D"``).
            edinet_code: FSA EDINET filer code (e.g. ``"E02144"``).
            going_concern_only: Filter to FSA EDINET Going Concern risk disclosures.
            limit: Maximum items returned.
            **extra_params: Additional filter options.

        Returns:
            ``StrataStreamResponse`` containing verified corporate stratigraphy records.
        """
        params = {
            "corporateNumber": corporate_number,
            "corporateNumbers": list(corporate_numbers) if corporate_numbers else None,
            "domain": domain,
            "domains": list(domains) if domains else None,
            "mode": mode,
            "lei": lei,
            "qualificationGrade": qualification_grade,
            "edinetCode": edinet_code,
            "goingConcernOnly": going_concern_only,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_corporate_registry", "jp-entity-reputation", params)

    def query_domain_posture(
        self,
        domains: Union[str, Sequence[str]],
        *,
        check_spf_dmarc: bool = True,
        check_rdap: bool = False,
        check_b2a_readiness: bool = False,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Inspect DNS, SPF/DMARC email posture, RDAP, ``llms.txt``/``mcp.json`` B2A readiness, and IAB ads.txt JCN posture (``domain-lookup``).

        Args:
            domains: Single domain string or sequence of up to 50 domains.
            check_spf_dmarc: Evaluate SPF and DMARC policies.
            check_rdap: Query RDAP registrar metadata.
            check_b2a_readiness: Probe ``/.well-known/mcp.json``, ``/llms.txt``, and agent headers.
            **extra_params: Additional ``domain-lookup`` parameters.

        Returns:
            ``StrataStreamResponse`` with per-domain posture diagnostics.
        """
        domain_list = [domains] if isinstance(domains, str) else list(domains)
        params = {
            "domains": domain_list,
            "checkSpfDmarc": check_spf_dmarc,
            "checkRdap": check_rdap,
            "checkB2aReadiness": check_b2a_readiness,
            **extra_params,
        }
        return self._execute_stream("query_domain_posture", "domain-lookup", params)

    def query_ats_jobs(
        self,
        *,
        company: Optional[str] = None,
        provider: Optional[Literal["greenhouse", "lever", "ashby", "workable", "smartrecruiters"]] = None,
        keyword: Optional[str] = None,
        remote_only: Optional[bool] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Global ATS Open Job Postings across Greenhouse, Lever, Ashby, Workable, and SmartRecruiters (``ats-jobs``).

        Args:
            company: Company board slug or identifier.
            provider: ATS platform identifier.
            keyword: Role or engineering skill keyword filter.
            remote_only: Restrict to remote-eligible roles.
            limit: Maximum postings returned.
            **extra_params: Additional ``ats-jobs`` parameters.

        Returns:
            ``StrataStreamResponse`` with normalized job postings.
        """
        params = {
            "company": company,
            "provider": provider,
            "keyword": keyword,
            "remoteOnly": remote_only,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_ats_jobs", "ats-jobs", params)

    def query_search_trends(
        self,
        keywords: Union[str, Sequence[str]],
        *,
        geo: str = "JP",
        timeframe: Optional[str] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Google Search Demand & Breakout Trend Velocity (``google-trends``).

        Args:
            keywords: Single keyword or sequence of keywords.
            geo: ISO country/region code (default ``"JP"``).
            timeframe: Optional window such as ``"now 7-d"`` or ``"today 3-m"``.
            **extra_params: Additional ``google-trends`` parameters.

        Returns:
            ``StrataStreamResponse`` with search velocity time series.
        """
        kw_list = [keywords] if isinstance(keywords, str) else list(keywords)
        params = {"keywords": kw_list, "geo": geo, "timeframe": timeframe, **extra_params}
        return self._execute_stream("query_search_trends", "google-trends", params)

    def query_court_foreclosures(
        self,
        *,
        prefecture: Optional[str] = None,
        court: Optional[str] = None,
        property_type: Optional[str] = None,
        max_minimum_bid_jpy: Optional[int] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Japan District Court Foreclosure Real Estate Auctions BIT (``jp-court-real-estate-auctions``).

        Args:
            prefecture: Prefecture name or 2-digit JIS code.
            court: District court name.
            property_type: Property classification (land, condo, building).
            max_minimum_bid_jpy: Upper bound on court minimum appraisal price in JPY.
            limit: Maximum auction lots returned.
            **extra_params: Additional ``jp-court-real-estate-auctions`` parameters.

        Returns:
            ``StrataStreamResponse`` with court auction schedules and minimum bids.
        """
        params = {
            "prefecture": prefecture,
            "court": court,
            "propertyType": property_type,
            "maxMinimumBidJpy": max_minimum_bid_jpy,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_court_foreclosures", "jp-court-real-estate-auctions", params)

    def query_regulatory_recalls(
        self,
        *,
        corporate_number: Optional[str] = None,
        query: Optional[str] = None,
        sub_layer: Optional[StrataSubLayer] = None,
        cas_number: Optional[str] = None,
        plant_code: Optional[str] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Japan KYB Sanctions, Product Recalls, Chemical & Food/Supplement Compliance (``jp-company-kyb-registry-delta``).

        Covers METI CSCL chemical substances, MHLW Standards (food additives, cosmetics,
        JP18 pharmacopoeia, JSQI 2021, quasi-drugs), CAA FFC/FOSHU & OEM Plant Codes,
        US CA Prop 65 to Japan chemical cross-walks, MHLW labor law violations, MLIT negative
        dispositions, JFTC/CAA orders, ISA Specified Skilled Worker Registered Support Orgs
        (10,124 JCNs), and IAB ads.txt JCN / ``sellers.json`` corporate publisher mappings (802 domains).

        Args:
            corporate_number: 13-digit Japan Corporate Number JCN.
            query: Keyword, ingredient, product, company, or publisher domain.
            sub_layer: Optional specialized sub-layer (e.g. ``"meti_cscl_chemical_registry"``, ``"caa_manufacturing_plant_codes"``, ``"corp_publisher_adstxt_sellers_map"``).
            cas_number: Chemical Abstracts Service (CAS) registry number.
            plant_code: CAA manufacturing plant code.
            limit: Maximum records returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with regulatory compliance and recall records.
        """
        params = {
            "corporateNumber": corporate_number,
            "query": query,
            "subLayer": sub_layer,
            "casNumber": cas_number,
            "plantCode": plant_code,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_regulatory_recalls", "jp-company-kyb-registry-delta", params)

    def query_procurement_tenders(
        self,
        *,
        corporate_number: Optional[str] = None,
        query: Optional[str] = None,
        ministry: Optional[str] = None,
        sub_layer: Optional[StrataSubLayer] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Japan Government Procurement Tenders, MIC Giteki Radio Certifications & MLIT Keishin Financials (``jp-giteki-tenders-intel``).

        Includes ministerial competitive tenders, MIC Technical Conformity Mark (Giteki)
        radio equipment approvals, and MLIT Keishin (Business Evaluation / Construction Industry
        Act P/X1/X2/Y/Z/W scores & 303k contractor financials).

        Args:
            corporate_number: 13-digit Japan Corporate Number JCN.
            query: Tender title, contractor name, or Giteki certification number.
            ministry: Procuring ministry or agency filter.
            sub_layer: Optional sub-layer such as ``"keishin_financials"`` or ``"gov_unified_qualifications"``.
            limit: Maximum records returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with procurement, Giteki, or MLIT Keishin records.
        """
        params = {
            "corporateNumber": corporate_number,
            "query": query,
            "ministry": ministry,
            "subLayer": sub_layer,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_procurement_tenders", "jp-giteki-tenders-intel", params)

    def query_cyber_advisories(
        self,
        *,
        cve_id: Optional[str] = None,
        vendor: Optional[str] = None,
        product: Optional[str] = None,
        ransomware_only: Optional[bool] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query CISA KEV Exploited Vulnerabilities, JVN Advisories & Cloud Status (``cisa-kev-threat-ai-status``).

        Args:
            cve_id: CVE identifier (e.g. ``"CVE-2024-3400"``).
            vendor: Affected software/hardware vendor.
            product: Affected product name.
            ransomware_only: Restrict to known ransomware-exploited CVEs.
            limit: Maximum advisories returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with vulnerability and cloud incident records.
        """
        params = {
            "cveId": cve_id,
            "vendor": vendor,
            "product": product,
            "ransomwareOnly": ransomware_only,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_cyber_advisories", "cisa-kev-threat-ai-status", params)

    def query_medical_facilities(
        self,
        *,
        corporate_number: Optional[str] = None,
        prefecture: Optional[str] = None,
        city: Optional[str] = None,
        specialty: Optional[str] = None,
        sub_layer: Optional[StrataSubLayer] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Japan Medical Facilities, Bed Counts, MHLW Elderly Care & CFA Childcare JCN Directory (``jp-healthcare-hospitals-directory``).

        Args:
            corporate_number: Operator 13-digit Japan Corporate Number JCN.
            prefecture: Prefecture name or 2-digit JIS code.
            city: Municipality name or 6-digit Mod-11 JIS city code.
            specialty: Clinical department or care service type.
            sub_layer: Optional sub-layer (``"mhlw_elderly_care_facilities_jcn"``, ``"cfa_childcare_facilities_jcn"``, ``"facility_brand_operator_links"``).
            limit: Maximum facilities returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with hospital, clinic, nursing care, and childcare facility records.
        """
        params = {
            "corporateNumber": corporate_number,
            "prefecture": prefecture,
            "city": city,
            "specialty": specialty,
            "subLayer": sub_layer,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_medical_facilities", "jp-healthcare-hospitals-directory", params)

    def query_securities_filings(
        self,
        *,
        corporate_number: Optional[str] = None,
        edinet_code: Optional[str] = None,
        sec_code: Optional[str] = None,
        query: Optional[str] = None,
        sub_layer: Optional[StrataSubLayer] = None,
        zengin_code: Optional[str] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query FSA EDINET Corporate Securities Filings, e-Stat Macro Indicators & Zengin Cutoff Schedules (``jp-edinet-financial-macro-feed``).

        Covers FSA EDINET annual/quarterly/extraordinary filings & XBRL fundamentals, MIC e-Stat
        macroeconomic statistics, BoJ time series, and Zengin Cutoff direct-debit bank/biller
        settlement cutoffs linked to Japan 13-digit Corporate Number JCN.

        Args:
            corporate_number: Filer or biller 13-digit Japan Corporate Number JCN.
            edinet_code: FSA EDINET code (e.g. ``"E02144"``).
            sec_code: 4- or 5-digit Tokyo Stock Exchange securities code.
            query: Company name, biller service, or e-Stat indicator keyword.
            sub_layer: Optional sub-layer (``"direct_debit_registry"``, ``"bank_debit_cutoff_facts"``, ``"biller_debit_schedules"``).
            zengin_code: 4-digit Zengin financial institution code.
            limit: Maximum records returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with FSA EDINET filings, e-Stat indicators, or Zengin Cutoff schedules.
        """
        params = {
            "corporateNumber": corporate_number,
            "edinetCode": edinet_code,
            "secCode": sec_code,
            "query": query,
            "subLayer": sub_layer,
            "zenginCode": zengin_code,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_securities_filings", "jp-edinet-financial-macro-feed", params)

    def query_patent_filings(
        self,
        *,
        corporate_number: Optional[str] = None,
        applicant: Optional[str] = None,
        ipc_code: Optional[str] = None,
        query: Optional[str] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query JPO Patents, Trademarks & B2A Software Registry (``jp-patent-saas-b2a-delta``).

        Args:
            corporate_number: Applicant 13-digit Japan Corporate Number JCN.
            applicant: Patent or trademark applicant name.
            ipc_code: International Patent Classification (IPC) or FI code prefix.
            query: Technical keyword or trademark string.
            limit: Maximum JPO filings returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with JPO Patents and trademark records.
        """
        params = {
            "corporateNumber": corporate_number,
            "applicant": applicant,
            "ipcCode": ipc_code,
            "query": query,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_patent_filings", "jp-patent-saas-b2a-delta", params)

    def query_wholesale_markets(
        self,
        *,
        prefecture: Optional[str] = None,
        city: Optional[str] = None,
        station_name: Optional[str] = None,
        commodity: Optional[str] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query MLIT Reinfolib Real Estate Transactions, Land Prices, Ekispert Rail Isochrones & Wholesale Markets (``jp-real-economy-geospatial-feed``).

        Args:
            prefecture: Prefecture name or 2-digit JIS code.
            city: Municipality name or 6-digit Mod-11 JIS city code.
            station_name: Rail station name for Ekispert transit reachability & land price lookup.
            commodity: Wholesale fresh produce/seafood commodity filter.
            limit: Maximum records returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with MLIT Reinfolib transactions, Ekispert rail metrics, and wholesale prices.
        """
        params = {
            "prefecture": prefecture,
            "city": city,
            "stationName": station_name,
            "commodity": commodity,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_wholesale_markets", "jp-real-economy-geospatial-feed", params)

    def query_golf_strategy(
        self,
        *,
        course_name: Optional[str] = None,
        club_head_model: Optional[str] = None,
        shaft_model: Optional[str] = None,
        carry_yards: Optional[float] = None,
        sub_layer: Optional[StrataSubLayer] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query ANSR Golf Expected-Value Shot Strategy & USGA Conforming Club Head/Shaft Physics DB (``ansr-golf-ev-engine``).

        Args:
            course_name: Golf course name or venue identifier.
            club_head_model: USGA conforming driver/iron head model.
            shaft_model: Golf shaft model for EI/torque matching.
            carry_yards: Player baseline carry distance in yards.
            sub_layer: Optional ``"golf_club_head_shaft_physics"`` sub-layer.
            **extra_params: Additional shot dispersion or wind parameters.

        Returns:
            ``StrataStreamResponse`` with Strokes Gained EV strategy or club physics matching records.
        """
        params = {
            "courseName": course_name,
            "clubHeadModel": club_head_model,
            "shaftModel": shaft_model,
            "carryYards": carry_yards,
            "subLayer": sub_layer,
            **extra_params,
        }
        return self._execute_stream("query_golf_strategy", "ansr-golf-ev-engine", params)

    def query_seismic_hazards(
        self,
        *,
        lat: Optional[float] = None,
        lng: Optional[float] = None,
        prefecture: Optional[str] = None,
        city: Optional[str] = None,
        radius_meters: Optional[int] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query NIED J-SHIS Seismic Hazard, Flood Depth, Geospatial POI & Shelter Proximity (``jp-places-poi-geospatial-intel``).

        Args:
            lat: WGS84 latitude in Japan.
            lng: WGS84 longitude in Japan.
            prefecture: Prefecture name or 2-digit JIS code.
            city: Municipality name or 6-digit Mod-11 JIS city code.
            radius_meters: Search radius in meters around ``(lat, lng)``.
            limit: Maximum geospatial POI/hazard records returned.
            **extra_params: Additional geospatial parameters.

        Returns:
            ``StrataStreamResponse`` with seismic amplification, flood hazard, and shelter distances.
        """
        params = {
            "lat": lat,
            "lng": lng,
            "prefecture": prefecture,
            "city": city,
            "radiusMeters": radius_meters,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_seismic_hazards", "jp-places-poi-geospatial-intel", params)

    def query_collectibles_pricing(
        self,
        *,
        query: Optional[str] = None,
        game: Optional[str] = None,
        set_code: Optional[str] = None,
        grade: Optional[str] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query Japan TCG & Graded Collectibles Secondary Market Pricing (``olipai-jp-tcg-collectibles-market``).

        Args:
            query: Card name, character, or SKU keyword.
            game: TCG title (e.g. Pokemon, One Piece, Yu-Gi-Oh).
            set_code: Expansion set code.
            grade: Grading tier (e.g. ``"PSA10"``, ``"raw"``).
            limit: Maximum market listings returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with Akihabara buyback/retail spreads and graded card prices.
        """
        params = {
            "query": query,
            "game": game,
            "setCode": set_code,
            "grade": grade,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream("query_collectibles_pricing", "olipai-jp-tcg-collectibles-market", params)

    def query_scientific_literature(
        self,
        *,
        query: Optional[str] = None,
        corporate_number: Optional[str] = None,
        institution: Optional[str] = None,
        kakenhi_project_id: Optional[str] = None,
        limit: Optional[int] = None,
        **extra_params: Any,
    ) -> StrataStreamResponse:
        """Query KAKENHI Grants, Cinii/J-STAGE Academic R&D Literature & Patent Citations (``jp-academic-rnd-patent-citation-feed``).

        Args:
            query: Research topic, principal investigator, or compound keyword.
            corporate_number: Co-research corporate partner 13-digit JCN.
            institution: University or national research institute name.
            kakenhi_project_id: JSPS KAKENHI grant project number.
            limit: Maximum publications/grants returned.
            **extra_params: Additional filter parameters.

        Returns:
            ``StrataStreamResponse`` with KAKENHI grants, academic papers, and industry patent citations.
        """
        params = {
            "query": query,
            "corporateNumber": corporate_number,
            "institution": institution,
            "kakenhiProjectId": kakenhi_project_id,
            "limit": limit,
            **extra_params,
        }
        return self._execute_stream(
            "query_scientific_literature", "jp-academic-rnd-patent-citation-feed", params
        )


class BodyClient(_BaseHttpClient):
    """Zero-dependency Python client for BODY Supplement & OTC X-Ray (``https://body.andque.com``).

    Provides 100% free, zero-auth read-only access to NIH DSLD 214,780 US dietary
    supplement labels, CAA FFC/FOSHU & OEM Plant Codes in Japan, Japanese OTC
    switch/generic active-ingredient equivalents (KEGG/JAPIC/MHLW Standards),
    PubMed clinical evidence grading, and FDA/MHLW safety alerts.

    Args:
        base_url: Base origin URL. Defaults to ``"https://body.andque.com"``.
        user_agent: Explicit HTTP ``User-Agent`` header. Defaults to ``"strata-jp-python-sdk/1.0.0"``.
        timeout: Per-request socket timeout in seconds. Defaults to ``30.0``.
        default_headers: Additional static HTTP headers included on every request.
        opener: Optional custom ``urllib.request.OpenerDirector``.
    """

    def __init__(
        self,
        *,
        base_url: str = DEFAULT_BODY_BASE_URL,
        user_agent: str = DEFAULT_USER_AGENT,
        timeout: float = 30.0,
        default_headers: Optional[Mapping[str, str]] = None,
        opener: Optional[urllib.request.OpenerDirector] = None,
    ) -> None:
        super().__init__(
            base_url=base_url,
            user_agent=user_agent,
            timeout=timeout,
            default_headers=default_headers,
            opener=opener,
        )

    def ask(self, query: str) -> BodyAskResponse:
        """Query BODY NLWeb ``/ask`` for Schema.org ``Drug`` / ``DietarySupplement`` X-Ray analysis ($0.00, zero auth).

        Args:
            query: Supplement ingredient, brand, or OTC product name (e.g. ``"Creatine"``, ``"NMN"``).

        Returns:
            ``BodyAskResponse`` with Schema.org ``itemListElement`` clinical & regulatory breakdown.
        """
        return cast(BodyAskResponse, self._request_json("/ask", query={"q": query}))

    def ask_stream(self, query: str) -> Iterator[SseEventFrame]:
        """Stream Server-Sent Events (``metadata``, ``result``, ``done``) from BODY ``/ask?stream=true``.

        Args:
            query: Supplement ingredient, brand, or OTC product name.

        Yields:
            ``SseEventFrame`` dictionaries.
        """
        return self._request_sse("/ask", query={"q": query, "stream": True})

    def list_mcp_tools(self) -> List[McpToolDefinition]:
        """List all 5 public read-only MCP tools at ``POST https://body.andque.com/mcp`` ($0.00, zero auth)."""
        result = self._rpc_call("/mcp", "tools/list", {})
        tools = result.get("tools", []) if isinstance(result, dict) else []
        return cast(List[McpToolDefinition], tools)

    def call_mcp_tool(
        self,
        name: Union[BodyMcpToolName, str],
        arguments: Optional[Mapping[str, Any]] = None,
    ) -> Any:
        """Invoke a public read-only MCP tool on ``POST https://body.andque.com/mcp`` ($0.00, zero auth).

        Args:
            name: One of ``BODY_MCP_TOOLS``.
            arguments: Tool input dictionary.

        Returns:
            Parsed JSON dictionary or text returned by the MCP tool.
        """
        result = self._rpc_call("/mcp", "tools/call", {"name": name, "arguments": dict(arguments or {})})
        if not isinstance(result, dict):
            return result
        if result.get("structuredContent") is not None:
            return result["structuredContent"]
        content_list = result.get("content")
        if isinstance(content_list, list) and content_list:
            first_text = content_list[0].get("text") if isinstance(content_list[0], dict) else None
            if isinstance(first_text, str):
                try:
                    return json.loads(first_text)
                except json.JSONDecodeError:
                    return first_text
        return result

    def xray_health_ingredient(self, query: str) -> Any:
        """Run full clinical, regulatory, and cost-per-mg X-Ray on a supplement or OTC ingredient.

        Cross-checks PubMed evidence tier, MHLW Standards, CAA FFC/FOSHU & OEM Plant Codes,
        and NIH DSLD 214,780 label benchmarks.

        Args:
            query: Ingredient or product name (e.g. ``"Magnesium Glycinate"``, ``"Loxonin"``).
        """
        return self.call_mcp_tool("xray_health_ingredient", {"query": query})

    def search_dsld_supplements(self, query: str, *, limit: int = 4) -> Any:
        """Search the NIH DSLD 214,780 US Dietary Supplement Label Database (``search_dsld_us_supplements``).

        Args:
            query: Supplement brand, active ingredient, or formulation keyword.
            limit: Number of label matches to return (1..6, default ``4``).
        """
        clamped_limit = max(1, min(6, int(limit)))
        return self.call_mcp_tool("search_dsld_us_supplements", {"query": query, "limit": clamped_limit})

    def find_jp_otc_generic_equivalents(self, query: str) -> Any:
        """Find Japanese OTC switch & generic active-ingredient equivalents (``find_jp_otc_generic_equivalents``).

        Args:
            query: Brand-name Japanese OTC drug or active ingredient.
        """
        return self.call_mcp_tool("find_jp_otc_generic_equivalents", {"query": query})

    def trace_caa_supplement_oem_plant(self, query: str) -> Any:
        """Trace CAA FFC/FOSHU & OEM Plant Codes to actual GMP contract manufacturers in Japan (``trace_caa_supplement_oem_plant``).

        Args:
            query: CAA plant sign/code, FFC notification number, or supplement brand.
        """
        return self.call_mcp_tool("trace_caa_supplement_oem_plant", {"query": query})

    def get_ingredient_weather_and_fda_alerts(self) -> Any:
        """Fetch live seasonal health advisories and FDA/MHLW ingredient safety alerts (``get_ingredient_weather_and_fda_alerts``)."""
        return self.call_mcp_tool("get_ingredient_weather_and_fda_alerts", {})
