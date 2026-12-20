/** What a run has cost, in dollars, as the provider reports it. */
export type CostMeter = {
  usd: number;
  /** Readers still going through a response. Await them before reading `usd`. */
  pending: Promise<void>[];
};

export const costMeter = (): CostMeter => ({ usd: 0, pending: [] });

/** The text blocks of one prompt that Anthropic may reuse: the rules and the latest turns. */
const TAIL_BREAKPOINTS = 2;

type Message = { role?: string; content?: unknown };

function mark(message: Message) {
  if (typeof message.content === "string") {
    if (!message.content) return;
    message.content = [{ type: "text", text: message.content }];
  }
  if (!Array.isArray(message.content)) return;
  const last: unknown = message.content.at(-1);
  if (last && typeof last === "object")
    (last as { cache_control?: unknown }).cache_control = {
      type: "ephemeral",
    };
}

/**
 * Anthropic bills a prompt prefix again on every call unless a block in it is
 * marked. The first system message and the last two turns carry a mark, so a
 * long run pays full price for what is new and a tenth for what it re-sends.
 */
export function markBreakpoints(body: { messages?: unknown }) {
  if (!Array.isArray(body.messages)) return;
  const messages = body.messages as Message[];
  const rules = messages.find(
    (message) => message.role === "system" || message.role === "developer",
  );
  if (rules) mark(rules);
  for (const message of messages
    .filter((item) => item.role === "user" || item.role === "tool")
    .slice(-TAIL_BREAKPOINTS))
    mark(message);
}

/** OpenRouter's own web search, run on its side and billed per search. */
const WEB_SEARCH = {
  type: "openrouter:web_search",
  parameters: { max_results: 5 },
} as const;

const COST = /"cost"\s*:\s*([0-9]+(?:\.[0-9]+)?(?:e-?[0-9]+)?)/gi;

async function readCost(stream: ReadableStream<Uint8Array>, meter: CostMeter) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let tail = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      tail = (tail + decoder.decode(value, { stream: true })).slice(-6_000);
    }
  } catch {
    return;
  }
  // The total is reported once, at the end of a response.
  const found = [...tail.matchAll(COST)].at(-1)?.[1];
  if (found) meter.usd += Number(found);
}

/**
 * `fetch` for OpenRouter: marks the prompt for caching, asks for the cost of
 * each response and, where wanted, adds its web search. The chat provider has
 * no option for any of these.
 */
export function openRouterFetch(
  options: { meter?: CostMeter; webSearch?: boolean } = {},
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    let next = init;
    if (typeof init?.body === "string")
      try {
        const body = JSON.parse(init.body) as Record<string, unknown>;
        if (
          typeof body.model === "string" &&
          body.model.startsWith("anthropic/")
        )
          markBreakpoints(body);
        body.usage = { include: true };
        if (options.webSearch)
          body.tools = [
            ...(Array.isArray(body.tools) ? body.tools : []),
            WEB_SEARCH,
          ];
        next = { ...init, body: JSON.stringify(body) };
      } catch {
        // Not a request we can read; send it as it is.
      }
    const response = await fetch(input, next);
    const { meter } = options;
    if (!(meter && response.body)) return response;
    const [forCaller, forMeter] = response.body.tee();
    meter.pending.push(readCost(forMeter, meter));
    return new Response(forCaller, response);
  }) as typeof fetch;
}
