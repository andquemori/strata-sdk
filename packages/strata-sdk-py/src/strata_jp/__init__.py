"""``strata-jp``: Zero-dependency Python SDK for STRATA and BODY."""

from .client import (
    DEFAULT_BODY_BASE_URL,
    DEFAULT_STRATA_BASE_URL,
    DEFAULT_USER_AGENT,
    BodyClient,
    StrataApiError,
    StrataClient,
)
from .types import (
    BODY_MCP_TOOLS,
    STRATA_CANONICAL_TOOLS,
    STRATA_STREAM_IDS,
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
    TappSealMetadata,
)

__version__ = "1.0.0"

__all__ = [
    "__version__",
    "DEFAULT_STRATA_BASE_URL",
    "DEFAULT_BODY_BASE_URL",
    "DEFAULT_USER_AGENT",
    "STRATA_STREAM_IDS",
    "STRATA_CANONICAL_TOOLS",
    "BODY_MCP_TOOLS",
    "StrataClient",
    "BodyClient",
    "StrataApiError",
    "StrataStreamId",
    "StrataCanonicalToolName",
    "StrataSubLayer",
    "BodyMcpToolName",
    "TappSealMetadata",
    "StrataProbeResponse",
    "StrataAskResponse",
    "SseEventFrame",
    "McpToolDefinition",
    "StrataStreamResponse",
    "BodyAskResponse",
]
