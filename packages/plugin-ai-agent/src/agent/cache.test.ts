import { afterEach, describe, expect, it } from "bun:test";
import { costMeter, markBreakpoints, openRouterFetch } from "./cache";

describe("prompt caching", () => {
  it("marks the rules and the last two turns, and nothing else", () => {
    const body = {
      messages: [
        { role: "system", content: "rules" },
        { role: "user", content: "first" },
        { role: "assistant", content: "ok" },
        { role: "user", content: "second" },
        { role: "tool", content: "result" },
      ],
    };
    markBreakpoints(body);
    const marked = body.messages.map(
      (message) =>
        Array.isArray(message.content) &&
        "cache_control" in (message.content.at(-1) as unknown as object),
    );
    expect(marked).toEqual([true, false, false, true, true]);
  });

  it("leaves a message without text alone", () => {
    const body = { messages: [{ role: "system", content: "" }] };
    markBreakpoints(body);
    expect(body.messages[0]?.content).toBe("");
  });
});

describe("the OpenRouter request", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });

  function capture(response: string) {
    const sent: Record<string, unknown>[] = [];
    globalThis.fetch = (async (_: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(response);
    }) as typeof fetch;
    return sent;
  }
  const request = (model: string, extra: object = {}) =>
    JSON.stringify({
      model,
      messages: [{ role: "system", content: "rules" }],
      ...extra,
    });

  it("asks for the cost, caches Claude and adds search only when wanted", async () => {
    const sent = capture("{}");
    await openRouterFetch({ webSearch: true })("https://x", {
      method: "POST",
      body: request("anthropic/claude-haiku-5.5", {
        tools: [{ type: "function" }],
      }),
    });
    expect(sent[0]?.usage).toEqual({ include: true });
    expect(JSON.stringify(sent[0]?.messages)).toContain("cache_control");
    expect(sent[0]?.tools).toHaveLength(2);

    await openRouterFetch()("https://x", {
      method: "POST",
      body: request("openai/gpt-6-sol"),
    });
    expect(JSON.stringify(sent[1]?.messages)).not.toContain("cache_control");
    expect(sent[1]?.tools).toBeUndefined();
  });

  it("adds up what responses cost, from the last total of each", async () => {
    capture(
      'data: {"usage":{"cost":0.01}}\n\ndata: {"usage":{"cost":0.0125,"cost_details":{"upstream_inference_cost":0.2}}}\n\n',
    );
    const meter = costMeter();
    const send = openRouterFetch({ meter });
    for (let call = 0; call < 2; call++)
      await (
        await send("https://x", { method: "POST", body: request("a/b") })
      ).text();
    await Promise.all(meter.pending);
    expect(meter.usd).toBeCloseTo(0.025, 6);
  });
});
