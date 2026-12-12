import { describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import { Relay } from "./relay";
import type { IncomingMessage } from "./types";

const message = {
  channelId: "C1",
  messageId: "1.0",
  userId: "U1",
  text: "status",
  direct: false,
  mentioned: true,
};

describe("chat relay", () => {
  it("signs its requests, delivers events and acknowledges them", async () => {
    const calls: { path: string; body: string; signed: boolean }[] = [];
    let delivered = false;
    const request = (async (url: URL, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      const body = String(init.body);
      const expected = createHmac("sha256", "s")
        .update(
          `${headers["x-dsui-timestamp"]}\nPOST\n${url.pathname}\n${body}`,
        )
        .digest("hex");
      calls.push({
        path: url.pathname,
        body,
        signed: headers["x-dsui-signature"] === expected,
      });
      if (JSON.parse(body).probe) return Response.json({ events: [] });
      if (delivered) {
        await Bun.sleep(5);
        return Response.json({ events: [] });
      }
      delivered = true;
      return Response.json({
        events: [
          { type: "unknown", id: "e0" },
          { type: "message", id: "e1", provider: "slack", message },
        ],
      });
    }) as unknown as typeof fetch;
    const relay = new Relay(
      {
        url: "https://panel.test/chat/assistant/",
        secret: "s",
        workspaceId: "w",
      },
      request,
    );
    const transport = relay.transport("slack");
    const received: IncomingMessage[] = [];
    await transport.start({
      onMessage: (item) => received.push(item),
      onButton: () => undefined,
      onJoined: () => undefined,
    });
    for (let i = 0; i < 100 && calls.length < 3; i++) await Bun.sleep(5);
    await transport.stop();
    expect(received).toEqual([{ ...message, files: [] }]);
    expect(calls.every((call) => call.signed)).toBe(true);
    expect(calls[0]?.path).toBe("/chat/assistant/inbox");
    expect(JSON.parse(calls[2]?.body ?? "{}")).toEqual({ ack: ["e0", "e1"] });
  });
});
