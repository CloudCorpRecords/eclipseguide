# BUILD REPORT — eclipseguide

Clean-room rebuild of `com.eclipsemission/eclipsemission`
v1.1.0 (remote-only MCP server at
`https://eclipsemission.com/mcp`),
built 2026-10-28 as a forwarding client. Package:
`@reneturcios/eclipseguide` 0.1.0, registry name
`io.github.CloudCorpRecords/eclipseguide`.

## Surface built

Full surface: **6 of 6 captured tools built**, none omitted.

| Tool | Required fields as served |
|------|---------------------------|
| `list_destinations` | (none) |
| `get_destination` | `destination` |
| `compare_destinations` | `destinations` |
| `plan_trip` | (none) |
| `get_flights` | (none) |
| `list_eclipse_sites` | (none) |

Every served tool carries exactly the keys `name`, `title`,
`description`, `inputSchema`, exactly as captured: the capture's
tools carry `title` keys and they are served verbatim. The tool
literals were generated programmatically from
`harness/fixtures/eclipsemission-tools.json` by the scripts at
`/tmp/b51-eclipseguide-scratch/gen.py` and
`/tmp/b51-eclipseguide-scratch/inject.py` (parse + re-serialise
into `src/forward.ts`; the generator's round-trip assertions
confirmed the emitted literal parses back to the fixture's tool
objects) — never retyped — and the registration-integrity test
suite plus the parity harness confirmed the served literals
deep-equal the fixture's tool objects. Tools are registered via
the MCP SDK low-level Server API
(`ListToolsRequestSchema` / `CallToolRequestSchema` handlers),
not McpServer+zod.

## Fixture conflicts

**None.** The spec and the fixture agree on the 6 tool names,
their titles, descriptions, schemas and required fields
(`get_destination`: `destination`; `compare_destinations`:
`destinations`; the other four tools carry no `required` key).

## Labelled reconstructions (from the spec's Wire section)

- Upstream endpoint pinned:
  `https://eclipsemission.com/mcp`.
- Env override `ECLIPSEGUIDE_MCP_URL` — labelled reconstruction.
- The registry record declares NO headers on the remote: no auth
  header is ever sent. Tests assert that no `Authorization`
  header is sent under any environment — including with key-like
  env vars (`ECLIPSEGUIDE_API_KEY`, `API_KEY`, `AUTHORIZATION`)
  set — and that no `X-API-Key` header is ever sent; upstream
  requests carry only `Content-Type`, `Accept` and, when issued,
  `Mcp-Session-Id`.
- Error rendering `eclipseguide error:` text for upstream
  failures — labelled reconstruction.
- Upstream results pass through verbatim, including
  `structuredContent`, `isError` and extra fields. tools/call is
  forwarded as streamable-HTTP JSON-RPC: initialize
  (protocolVersion `2025-03-26`) → notifications/initialized →
  tools/call, honouring `Mcp-Session-Id` when issued; plain-JSON
  and SSE replies are both parsed. The forwarding core takes an
  injectable fetch; tests stub the upstream — no live network
  calls in tests.

## Deviations

**None.** (The lockfile succeeded on Route 3, the offline
route, at the first attempt; no fallback was needed.)

## Lockfile

- Route: **Route 3** (offline):
  `npm install --package-lock-only --ignore-scripts --offline`,
  generated clean in the build dir with no `node_modules` and no
  pre-existing lockfile.
- Parses as JSON; `name` == `@reneturcios/eclipseguide`.
- Package entries: **128**.
- sha256: `5e2656b15bdac20b6a1fd9ad8a800d8692dc2fe332bd9c1d3d6c80a878fdca7b`
  (re-verified unchanged after the subsequent full `npm install`).

## server.json

- Description exactly: "2027 total solar eclipse guide: destinations, totality, lodging costs and flight fares read." —
  **92 characters** (verified programmatically from the file).
- npm package entry carries `"version": "0.1.0"`; the OCI entry
  (`ghcr.io/cloudcorprecords/eclipseguide:0.1.0`) carries **no**
  `version` field. Both entries carry packageArguments
  `[{type: positional, value: mcp}]` and transport stdio.
  Dockerfile (node:20-alpine, both stages) carries the label
  `io.modelcontextprotocol.server.name="io.github.CloudCorpRecords/eclipseguide"`.
  Container workflow `IMAGE` is `ghcr.io/cloudcorprecords/eclipseguide`
  and its smoke test asserts the server name `eclipseguide`.

## Verification (all run 2026-10-28)

1. `tsc --noEmit` (direct binary) → exit 0.
2. `npm run build` → exit 0; real `dist/` produced (cli, forward,
   index, mcp, types — .js, .d.ts, .js.map each).
3. `node dist/cli.js --version` → `0.1.0`.
4. Tests (`npm test` — `tsx --test test/*.test.ts`, fake-fetch
   only) → **56 tests, 56 pass, 0 fail** (registration-integrity
   suite deep-equals the served tools/list against the fixture's
   6 tools, including required-key exactness and title-key
   assertions, plus session handling/reuse, env override, the
   no-Authorization / no-X-API-Key assertions under any
   environment, verbatim argument forwarding and result
   pass-through including structuredContent and upstream
   isError, SSE parsing, error rendering for both the
   JSON-RPC-error and transport-failure paths, MCP-layer
   validation, and CLI behaviour including a working subcommand
   for each of the 6 tools against a local stub server).
5. Parity: `python3 /home/hatch/workspace/mcp-rebuild-100/harness/parity.py --original /home/hatch/workspace/mcp-rebuild-100/harness/fixtures/eclipsemission-tools.json --rebuild "stdio:node /home/hatch/workspace/mcp-rebuild-100/builds/eclipseguide/dist/cli.js mcp" --out /home/hatch/workspace/mcp-rebuild-100/builds/eclipseguide/parity-out` → **verdict PASS, parity 100.0**
   (6/6 identical, 0 missing, 0 extra, no schema diffs). Output in
   `parity-out/`.
