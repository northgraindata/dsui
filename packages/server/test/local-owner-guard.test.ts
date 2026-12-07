import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { localOwnerGuard, parseAllowedHosts } from "../src/auth";

const app = (allowedHosts: string[] = []) => {
  const server = new Hono();
  server.use("/api/*", localOwnerGuard(allowedHosts));
  server.all("/api/x", (context) => context.json({ ok: true }));
  return server;
};
const call = (
  server: Hono,
  method: string,
  headers: Record<string, string> = {},
) =>
  server.request("http://dsui.test/api/x", {
    method,
    headers: { host: "dsui.test:4192", ...headers },
    body: method === "GET" ? undefined : "{}",
  });

describe("localOwnerGuard", () => {
  test("lets reads and header-less callers through", async () => {
    expect(
      (await call(app(), "GET", { origin: "https://evil.example" })).status,
    ).toBe(200);
    expect((await call(app(), "POST")).status).toBe(200);
  });

  test("refuses a cross-site write, with or without a preflight", async () => {
    const attempts: Record<string, string>[] = [
      { "sec-fetch-site": "cross-site", "content-type": "text/plain" },
      { "sec-fetch-site": "same-site" },
      { origin: "https://evil.example" },
      { origin: "null" },
    ];
    for (const headers of attempts)
      expect((await call(app(), "POST", headers)).status).toBe(403);
    expect(
      (await call(app(), "DELETE", { "sec-fetch-site": "cross-site" })).status,
    ).toBe(403);
  });

  test("accepts the page DSUI itself served", async () => {
    expect(
      (await call(app(), "POST", { "sec-fetch-site": "same-origin" })).status,
    ).toBe(200);
    expect(
      (await call(app(), "POST", { origin: "http://dsui.test:4192" })).status,
    ).toBe(200);
  });

  test("checks Host only when a list is configured", async () => {
    expect((await call(app(), "GET", { host: "rebind.example" })).status).toBe(
      200,
    );
    const strict = app(["dsui.internal"]);
    expect((await call(strict, "GET", { host: "rebind.example" })).status).toBe(
      421,
    );
    expect(
      (await call(strict, "GET", { host: "dsui.internal:4192" })).status,
    ).toBe(200);
    expect((await call(strict, "GET", { host: "localhost:4192" })).status).toBe(
      200,
    );
    expect((await call(strict, "GET", { host: "127.0.0.1" })).status).toBe(200);
  });

  test("reads the host list from a comma separated value", () => {
    expect(parseAllowedHosts(" A.example, b.example ,")).toEqual([
      "a.example",
      "b.example",
    ]);
    expect(parseAllowedHosts(undefined)).toEqual([]);
  });
});
