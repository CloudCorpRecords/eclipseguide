/**
 * eclipseguide core: a forwarding client for the hosted
 * EclipseMission MCP server.
 *
 * Nothing about the eclipse is computed here.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title, description and
 * inputSchema exactly as captured). A tools/call travels
 * upstream over a streamable-HTTP JSON-RPC session: an
 * initialize POST, a notifications/initialized POST,
 * then the tools/call POST, carrying the
 * Mcp-Session-Id response header on later requests when
 * the upstream issues one. The session opens lazily on
 * the first forwarded call and is reused for the
 * client's lifetime.
 *
 * The endpoint is pinned to
 * https://eclipsemission.com/mcp
 * and may be replaced with the ECLIPSEGUIDE_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the upstream remote, so no auth header is
 * ever sent, under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures -- an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out -- become an isError result
 * whose text begins with `eclipseguide error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://eclipsemission.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/eclipsemission-tools.json; generated     */
/* programmatically by parsing and re-serialising the fixture JSON,     */
/* never retyped). The 6 captured tools are built.                    */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "list_destinations",
    "title": "Where to see the 2027 eclipse, cheapest first",
    "description": "Every place EclipseMission has measured for the total solar eclipse of 2 August 2027, in the order of the site's ranking: the places every reader can go to, ranked by lodging price per person, cheapest first, then Mecca, priced but unranked (entry restricted to Muslims). For each: totality duration (our validated oracle), lodging for two adults over four nights, 31 July to 4 August 2027 (mean of the ten cheapest rooms, dated), the Eclipse Premium (that price over the same search a week later), cloud as a range of two reanalyses, heat, public-transport access, the nearest airport and our one-word verdict. Filters narrow the list; they never reorder it.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "max_price_per_person_eur": {
          "type": "number",
          "minimum": 0,
          "description": "Keep places whose four-night stay costs at most this per person, in EUR (the price for two, halved)."
        },
        "min_totality_seconds": {
          "type": "number",
          "minimum": 0,
          "description": "Keep places with at least this much totality, in seconds (the longest on our list is about 381)."
        },
        "country": {
          "type": "string",
          "description": "Keep one country, by English name or ISO code, whatever the case: Egypt, Gibraltar, Morocco, Saudi Arabia, Spain, Tunisia."
        },
        "open_to_all_visitors": {
          "type": "boolean",
          "description": "true leaves out places whose entry is restricted (Mecca, closed to non-Muslims)."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_destination",
    "title": "Every figure for one destination",
    "description": "Everything EclipseMission holds on one place, each figure with its source and reading day: the eclipse (duration, and contact times where our oracle has them), lodging (eclipse week, week after, the two eclipse nights, solo traveller and hostels where measured, with the ten prices behind each mean), sky, heat, entry regime by passport, the cost of the observation itself, access and the airfares read to its airport.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "destination": {
          "type": "string",
          "enum": [
            "mecca",
            "chefchaouen",
            "tangier",
            "jeddah",
            "djerba",
            "tetouan",
            "marsa-alam",
            "siwa-oasis",
            "luxor",
            "cadiz",
            "gibraltar"
          ],
          "description": "The destination key, as list_destinations returns it."
        },
        "passport": {
          "type": "string",
          "enum": [
            "FR",
            "GB",
            "US",
            "CA",
            "SA",
            "AE",
            "MA"
          ],
          "description": "ISO code of the traveller's passport: returns that passport's entry regime in full. Without it, one short line per passport we cover."
        }
      },
      "required": [
        "destination"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "compare_destinations",
    "title": "Two to four destinations side by side",
    "description": "The figures a choice between places turns on, for two to four destinations at once, in the order of the site's ranking whatever the order asked: totality and its times, lodging (eclipse-week mean, per person, Eclipse Premium, reading day), both ends of the cloud range, heat, access, airport, the cost of the observation, and the entry regime of one passport or of each passport we cover. get_destination has the rest.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "destinations": {
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "mecca",
              "chefchaouen",
              "tangier",
              "jeddah",
              "djerba",
              "tetouan",
              "marsa-alam",
              "siwa-oasis",
              "luxor",
              "cadiz",
              "gibraltar"
            ]
          },
          "minItems": 2,
          "maxItems": 4,
          "uniqueItems": true,
          "description": "Two to four destination keys, as list_destinations returns them."
        },
        "passport": {
          "type": "string",
          "enum": [
            "FR",
            "GB",
            "US",
            "CA",
            "SA",
            "AE",
            "MA"
          ],
          "description": "ISO code of the traveller's passport. Without it, one short line per passport we cover."
        }
      },
      "required": [
        "destinations"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "plan_trip",
    "title": "Where one traveller can go, from their airport and passport",
    "description": "The destinations that fit one traveller, in the order of the site's ranking, each with its lodging figure, totality and sky, the entry regime of their passport, and the fares we have read from their airport to it. The fares and the stay are given side by side, never summed: they are different searches, read on different days. A place with no fare read from that airport is kept, with a note: that is a gap in our readings, not a claim that no flight exists.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "origin": {
          "type": "string",
          "pattern": "^[A-Za-z]{3}$",
          "description": "IATA code of the departure airport, e.g. MAD."
        },
        "passport": {
          "type": "string",
          "enum": [
            "FR",
            "GB",
            "US",
            "CA",
            "SA",
            "AE",
            "MA"
          ],
          "description": "ISO code of the traveller's passport: each place then carries that passport's entry regime."
        },
        "max_price_per_person_eur": {
          "type": "number",
          "minimum": 0,
          "description": "Keep places whose four-night stay costs at most this per person, in EUR."
        },
        "min_totality_seconds": {
          "type": "number",
          "minimum": 0,
          "description": "Keep places with at least this much totality, in seconds."
        },
        "country": {
          "type": "string",
          "description": "Keep one country, by English name or ISO code, whatever the case: Egypt, Gibraltar, Morocco, Saudi Arabia, Spain, Tunisia."
        },
        "open_to_all_visitors": {
          "type": "boolean",
          "description": "true leaves out places whose entry is restricted (Mecca, closed to non-Muslims)."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_flights",
    "title": "Airfares we have read for the 2027 eclipse",
    "description": "The airfares EclipseMission has read, each dated and sourced. Two families that must never be added together: Google Flights searches (return trip, two adults, as the search displayed it) and easyJet fares read at the airline (one seat, one way). Filter by departure airport, destination, or both. A route we have not read is absent, which is not a claim that no flight exists.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "origin": {
          "type": "string",
          "pattern": "^[A-Za-z]{3}$",
          "description": "IATA code of the departure airport, e.g. CDG."
        },
        "destination": {
          "type": "string",
          "enum": [
            "mecca",
            "chefchaouen",
            "tangier",
            "jeddah",
            "djerba",
            "tetouan",
            "marsa-alam",
            "siwa-oasis",
            "luxor",
            "cadiz",
            "gibraltar"
          ],
          "description": "The destination key, as list_destinations returns it."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "list_eclipse_sites",
    "title": "Points along the 2027 path, with totality and cloud",
    "description": "Points along the path of the 2 August 2027 eclipse for which our oracle computed totality once — towns, capes, peaks, monuments — with the cloud range of two reanalyses at each. Points, not destinations: nothing was priced there and no entry or access was read. Points outside the path carry no totality. No coordinates are taken: the list is fixed, and a place absent from it has not been computed.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "country": {
          "type": "string",
          "description": "Keep one country, by ISO code or English name, whatever the case, e.g. ES or Spain."
        },
        "min_totality_seconds": {
          "type": "number",
          "minimum": 0,
          "description": "Keep points with at least this much totality, in seconds."
        },
        "max_cloud_pct": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Keep points whose cloud range stays at or under this percentage at its high end."
        },
        "in_path": {
          "type": "boolean",
          "description": "true keeps points inside the path of totality, false those outside."
        },
        "sort": {
          "type": "string",
          "enum": [
            "name",
            "totality"
          ],
          "description": "name (default) is the order of the file; totality puts the longest first."
        }
      },
      "additionalProperties": false
    }
  }
];
export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured built surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `eclipseguide error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class EclipseguideClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).ECLIPSEGUIDE_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the upstream
    // remote: no Authorization header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "eclipseguide", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): EclipseguideClient {
  return new EclipseguideClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new EclipseguideClient(deps).callTool(name, args);
}
