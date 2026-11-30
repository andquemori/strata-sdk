"""Live production smoke tests for ``strata-jp`` against STRATA and BODY."""

from __future__ import annotations

import io
import json
from pathlib import Path
import sys
import unittest
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from strata_jp import (
    BODY_MCP_TOOLS,
    DEFAULT_USER_AGENT,
    STRATA_CANONICAL_TOOLS,
    BodyClient,
    StrataApiError,
    StrataClient,
)


class _HeaderRecordingHandler(urllib.request.BaseHandler):
    def __init__(self) -> None:
        self.seen_user_agents: list[str] = []

    def default_open(self, req: urllib.request.Request) -> urllib.response.addinfourl:
        ua = req.get_header("User-agent") or req.headers.get("User-Agent") or ""
        self.seen_user_agents.append(ua)
        body = json.dumps(
            {
                "ok": True,
                "streamId": "jp-entity-reputation",
                "targetKey": "6010001269339",
                "recordExists": True,
                "prefCode": "13",
                "cityCode": "131016",
            }
        ).encode("utf-8")
        resp = urllib.response.addinfourl(io.BytesIO(body), {}, req.full_url, code=200)
        resp.msg = "OK"  # type: ignore[attr-defined]
        return resp


class StrataJpLiveSmokeTests(unittest.TestCase):
    def test_explicit_user_agent_header_injected(self) -> None:
        recorder = _HeaderRecordingHandler()
        opener = urllib.request.build_opener(recorder)
        client = StrataClient(opener=opener)
        res = client.probe_corporate_registry("6010001269339")
        self.assertTrue(res["ok"])
        self.assertEqual(recorder.seen_user_agents, [DEFAULT_USER_AGENT])

    def test_live_strata_probe_ask_sse_mcp_and_x402_challenge(self) -> None:
        strata = StrataClient()

        probe = strata.probe_corporate_registry("6010001269339")
        self.assertTrue(probe.get("ok"))
        self.assertEqual(probe.get("streamId"), "jp-entity-reputation")
        self.assertEqual(probe.get("prefCode"), "13")
        self.assertEqual(probe.get("cityCode"), "131016")

        ask_res = strata.ask("6010001269339")
        self.assertTrue(ask_res.get("ok"))
        self.assertEqual(ask_res["resolution"]["extractedJcn"], "6010001269339")

        events = [frame["event"] for frame in strata.ask_stream("6010001269339")]
        self.assertIn("metadata", events)
        self.assertIn("result", events)
        self.assertIn("done", events)

        tools = strata.list_mcp_tools()
        self.assertEqual(len(tools), 18)
        tool_names = {t["name"] for t in tools}
        self.assertEqual(tool_names, set(STRATA_CANONICAL_TOOLS))

        mcp_probe = strata.call_mcp_tool(
            "probe_stream_inventory",
            {"streamId": "jp-entity-reputation", "corporateNumber": "6010001269339"},
        )
        self.assertIsInstance(mcp_probe, dict)

        with self.assertRaises(StrataApiError) as ctx:
            strata.query_x402("jp-entity-reputation", {"corporateNumber": "6010001269339"})
        self.assertEqual(ctx.exception.status, 402)
        self.assertTrue(bool(ctx.exception.payment_required_header))

    def test_live_body_ask_sse_and_mcp_tools(self) -> None:
        body = BodyClient()

        tools = body.list_mcp_tools()
        self.assertEqual(len(tools), 5)
        self.assertEqual({t["name"] for t in tools}, set(BODY_MCP_TOOLS))

        ask_res = body.ask("Creatine")
        self.assertEqual(ask_res.get("protocol"), "NLWeb/1.0")
        self.assertEqual(ask_res.get("query"), "Creatine")
        self.assertIn("plainVerdict", ask_res)

        events = [frame["event"] for frame in body.ask_stream("NMN")]
        self.assertIn("metadata", events)
        self.assertIn("result", events)
        self.assertIn("done", events)

        dsld = body.search_dsld_supplements("Magnesium Glycinate", limit=2)
        self.assertIsNotNone(dsld)


if __name__ == "__main__":
    unittest.main()
