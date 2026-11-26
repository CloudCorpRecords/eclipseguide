# Changelog

## 0.1.0 (2026-10-28)

- First release: a forwarding client for the hosted EclipseMission MCP server. The 6 captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `list_destinations`, `get_destination`, `compare_destinations`, `plan_trip`, `get_flights`, `list_eclipse_sites`. Each tool carries its captured `title` key, served verbatim.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `eclipseguide error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The upstream endpoint can be overridden via `ECLIPSEGUIDE_MCP_URL`. The upstream record declares no headers, so no auth header is ever sent.
