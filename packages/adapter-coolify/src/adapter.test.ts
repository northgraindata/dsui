import { describe, expect, test } from "bun:test";
import { apiRoot, CoolifyClient, CoolifyError } from "./client.js";
import { coolifyConnectionSchema } from "./context.js";

const config = {
  baseUrl: "https://c.example.com/some/path?x=1",
  apiToken: "s3cr3t-value",
};

function client(handler: (url: URL, init: RequestInit) => Response) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const request = async (input: URL, init: RequestInit) => {
    calls.push({ url: input, init });
    return handler(input, init);
  };
  return { api: new CoolifyClient(config, request), calls };
}

describe("connection", () => {
  test("accepts http and https only", () => {
    expect(
      coolifyConnectionSchema.safeParse({
        baseUrl: "ftp://x.com",
        apiToken: "t",
      }).success,
    ).toBe(false);
    expect(
      coolifyConnectionSchema.safeParse({
        baseUrl: "http://10.0.0.2:8000",
        apiToken: "t",
      }).success,
    ).toBe(true);
  });
  test("the API root ignores a pasted path", () => {
    expect(apiRoot(config.baseUrl).href).toBe("https://c.example.com/api/v1");
  });
});

describe("client", () => {
  test("sends the token as a bearer and refuses redirects", async () => {
    const { api, calls } = client(() => new Response("[]"));
    await api.applications();
    expect(calls[0]?.url.href).toBe(
      "https://c.example.com/api/v1/applications",
    );
    expect(
      (calls[0]?.init.headers as Record<string, string>)?.authorization,
    ).toBe("Bearer s3cr3t-value");
    expect(calls[0]?.init.redirect).toBe("error");
  });
  test("a refused token is named without echoing it", async () => {
    const { api } = client(
      () => new Response("nope s3cr3t-value", { status: 401 }),
    );
    const error = await api.servers().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CoolifyError);
    expect(String((error as Error).message)).not.toContain("s3cr3t");
  });
  test("an unexpected body is an error, not an empty list", async () => {
    const { api } = client(() => new Response('{"a":1}'));
    await expect(api.services()).rejects.toThrow("unexpected format");
  });
  test("deploy tries POST then falls back to GET on 405", async () => {
    const { api, calls } = client((_, init) =>
      init.method === "POST"
        ? new Response("", { status: 405 })
        : new Response(
            '{"deployments":[{"message":"queued","deployment_uuid":"d1"}]}',
          ),
    );
    const result = await api.deploy("abcdefgh", true);
    expect(calls.map((c) => c.init.method)).toEqual(["POST", "GET"]);
    expect(calls[1]?.url.searchParams.get("force")).toBe("true");
    expect(result.deployments?.[0]?.deployment_uuid).toBe("d1");
  });
  test("a failing deploy is not retried as GET", async () => {
    const { api, calls } = client(() => new Response("", { status: 500 }));
    await expect(api.restart("abcdefgh")).rejects.toThrow("HTTP 500");
    expect(calls).toHaveLength(1);
  });
});
