import { describe, expect, test } from "bun:test";
import { bigqueryAdapter } from "./adapter.js";
import { createBigQueryClient } from "./client.js";
import { keyConnectionSchema } from "./context.js";
import { navigation } from "./navigation.js";
import { tableOf } from "./pages/catalog.js";
import { jobSource } from "./resources.js";
import { flatten, records } from "./values.js";

const config = keyConnectionSchema.parse({
  method: "service-account",
  projectId: "acme-analytics",
  keyFile: "/tmp/key.json",
});

function client(answer: (url: URL, init?: RequestInit) => Response) {
  const seen: URL[] = [];
  const send = (async (input: URL, init?: RequestInit) => {
    seen.push(input);
    return answer(input, init);
  }) as unknown as typeof fetch;
  return {
    seen,
    api: createBigQueryClient(config, async () => "token", send),
  };
}

describe("client", () => {
  test("lists only the caller's jobs when listing everyone's is refused", async () => {
    const { api, seen } = client((url) =>
      url.searchParams.get("allUsers") === "true"
        ? Response.json(
            { error: { message: "denied", errors: [{ reason: "x" }] } },
            { status: 403 },
          )
        : Response.json({ jobs: [] }),
    );
    expect((await api.jobs(10)).ownOnly).toBe(true);
    expect(seen).toHaveLength(2);
  });

  test("follows page tokens", async () => {
    const { api } = client((url) =>
      Response.json({
        datasets: [
          {
            datasetReference: {
              datasetId: url.searchParams.get("pageToken") ?? "first",
            },
          },
        ],
        nextPageToken: url.searchParams.has("pageToken") ? undefined : "second",
      }),
    );
    expect(await api.datasets()).toEqual(["first", "second"]);
  });

  test("sends the bytes limit with every query", async () => {
    let body: Record<string, unknown> = {};
    const { api } = client((_, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({ jobComplete: true });
    });
    await api.query("SELECT 1", 10);
    expect(body.maximumBytesBilled).toBe(String(1024 ** 4));
    expect(body.useLegacySql).toBe(false);
  });
});

describe("values", () => {
  const fields = [
    { name: "at", type: "TIMESTAMP" },
    {
      name: "params",
      type: "RECORD",
      mode: "REPEATED",
      fields: [{ name: "key", type: "STRING" }],
    },
  ];

  test("rebuilds repeated records and timestamps from the wire format", () => {
    expect(
      records(fields, [
        { f: [{ v: "0" }, { v: [{ v: { f: [{ v: "page" }] } }] }] },
      ]),
    ).toEqual([{ at: "1970-01-01T00:00:00.000Z", params: [{ key: "page" }] }]);
  });

  test("names nested columns by their path", () => {
    expect(flatten(fields).map((column) => column.name)).toEqual([
      "at",
      "params",
      "params.key",
    ]);
  });
});

test("reads the table from a key whose project has a dot", () => {
  expect(tableOf("acme.com:web.marts.fct_orders")).toEqual({
    dataset: "marts",
    table: "fct_orders",
  });
});

describe("pages", () => {
  test("every navigation entry has a page", () => {
    const pages = bigqueryAdapter.pages.map((page) => page.path);
    for (const group of navigation)
      for (const item of group.items) expect(pages).toContain(item.path);
  });

  test("names the tool each query came from", () => {
    const source = (jobId: string, query: string) =>
      jobSource({
        jobReference: { projectId: "p", jobId },
        configuration: { query: { query } },
      });
    expect(source("scheduled_query_1", "SELECT 1")).toBe("Scheduled");
    expect(source("bquxjob_1", "SELECT 1")).toBe("Console");
    expect(source("job_1", "-- Looker Query Context\nSELECT 1")).toBe("Looker");
  });
});
