import { afterEach, expect, spyOn, test } from "bun:test";
import { type Connection, configSchema, connectionSchema } from "./model";
import {
  approveChange,
  draftChangeSchema,
  mergeChange,
  openDraftChange,
} from "./publish";
import { clearGithubTokens } from "./token-source";

const version = "a".repeat(40);
const item: Connection = {
  ...connectionSchema.parse({
    serviceId: "retail",
    provider: "github",
    repository: "org/repo",
    branch: "main",
    folder: "dbt",
  }),
  id: "fbbf3b6a-c0d8-4023-9717-8d9f421a4bd5",
  revision: 1,
  status: "ready",
  lastAttemptAt: null,
  lastFetchedAt: null,
  error: null,
  version,
};
const config = configSchema.parse({ githubToken: "t" });
const change = draftChangeSchema.parse({
  title: "Add orders_daily model",
  version,
  changes: [{ path: "models/orders_daily.sql", content: "select 1" }],
});
const sent: { path: string; method: string; body: any }[] = [];
let restore: () => void = () => undefined;
afterEach(() => {
  restore();
  sent.length = 0;
});

function github(head: string, mergeStatus = 200) {
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const path = String(input).replace(
          "https://api.github.com/repos/org/repo",
          "",
        );
        if (init?.body)
          sent.push({
            path,
            method: init.method ?? "GET",
            body: JSON.parse(String(init.body)),
          });
        if (path.startsWith("/git/ref/heads/"))
          return Response.json({ object: { sha: head } });
        if (path.startsWith("/git/trees/"))
          return Response.json({ truncated: false, tree: [] });
        if (path.endsWith("/merge"))
          return Response.json(
            { sha: "b".repeat(40) },
            { status: mergeStatus },
          );
        if (path === "/pulls")
          return Response.json({
            html_url: "https://github.test/1",
            number: 1,
          });
        return Response.json({ sha: "b".repeat(40) });
      },
      { preconnect: globalThis.fetch.preconnect },
    ),
  );
  restore = () => spy.mockRestore();
}

const open = (target: Connection = item) =>
  openDraftChange(config, target, change, "1234", AbortSignal.timeout(5_000));

test("opens a draft from a new branch, with paths under the folder", async () => {
  github(version);
  const result = await open();
  expect(result.branch).toBe("dsui/add-orders-daily-model-1234");
  const tree = sent.find((call) => call.path === "/git/trees");
  expect(tree?.body.tree[0].path).toBe("dbt/models/orders_daily.sql");
  const pr = sent.find((call) => call.path === "/pulls");
  expect(pr?.body).toMatchObject({ draft: true, base: "main" });
});

test("writes nothing when the branch moved since the files were read", async () => {
  github("c".repeat(40));
  await expect(open()).rejects.toThrow("branch moved");
  expect(sent).toHaveLength(0);
});

test("refuses repositories it cannot publish to", async () => {
  await expect(open({ ...item, provider: "local" })).rejects.toThrow(
    "only supported for GitHub",
  );
});

test("merges its pull request at once when asked to", async () => {
  github(version);
  const merged = await mergeChange(
    config,
    item,
    change,
    "1234",
    AbortSignal.timeout(5_000),
  );
  expect(merged).toMatchObject({ number: 1, sha: "b".repeat(40) });
  expect(sent.find((call) => call.path === "/pulls")?.body.draft).toBe(false);
  expect(sent.at(-1)).toMatchObject({
    path: "/pulls/1/merge",
    method: "PUT",
    body: { merge_method: "squash" },
  });
});

function answering(status: number) {
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const path = String(input).replace(
          "https://api.github.com/repos/org/repo",
          "",
        );
        if (init?.body)
          sent.push({
            path,
            method: init.method ?? "GET",
            body: JSON.parse(String(init.body)),
          });
        return Response.json({}, { status });
      },
      { preconnect: globalThis.fetch.preconnect },
    ),
  );
  restore = () => spy.mockRestore();
}

test("approves a pull request", async () => {
  answering(200);
  const result = await approveChange(
    config,
    item,
    7,
    AbortSignal.timeout(5_000),
  );
  expect(result).toEqual({ approved: true });
  expect(sent[0]).toMatchObject({
    path: "/pulls/7/reviews",
    method: "POST",
    body: { event: "APPROVE" },
  });
});

test("says a person must approve when GitHub refuses the review", async () => {
  answering(422);
  const result = await approveChange(
    config,
    item,
    7,
    AbortSignal.timeout(5_000),
  );
  expect(result.approved).toBe(false);
  expect(result.reason).toContain("Ask a person to approve");
});

test("a merge GitHub holds back names the open pull request and asks for an approval", async () => {
  github(version, 405);
  await expect(
    mergeChange(config, item, change, "1234", AbortSignal.timeout(5_000)),
  ).rejects.toThrow("https://github.test/1");
});

/** DSUI Cloud's token service, which hands out a read-only token unless asked otherwise. */
function cloud(writing: "allowed" | "not-allowed" | "not-granted") {
  clearGithubTokens();
  const written: (string | null)[] = [];
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.origin === "https://panel.example.com") {
          const access = url.searchParams.get("access") ?? "read";
          if (access === "write" && writing !== "allowed")
            return Response.json({ reason: writing }, { status: 403 });
          return Response.json({
            token: access,
            expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
          });
        }
        const bearer = new Headers(init?.headers).get("Authorization");
        if (init?.method === "POST") written.push(bearer);
        if (init?.method === "POST" && bearer !== "Bearer write")
          return new Response("{}", { status: 403 });
        const path = url.pathname.replace("/repos/org/repo", "");
        if (path.startsWith("/git/ref/heads/"))
          return Response.json({ object: { sha: version } });
        if (path.startsWith("/git/trees/"))
          return Response.json({ truncated: false, tree: [] });
        if (path === "/pulls")
          return Response.json({ html_url: "https://pr", number: 7 });
        return Response.json({ sha: "c".repeat(40) });
      },
      { preconnect: globalThis.fetch.preconnect },
    ),
  );
  restore = () => spy.mockRestore();
  return written;
}

const fromCloud = configSchema.parse({
  githubTokenSource: {
    url: "https://panel.example.com/github/token",
    secret: "s",
  },
});
const publishDraft = () =>
  openDraftChange(fromCloud, item, change, "x1", new AbortController().signal);

test("publishing asks DSUI Cloud for a token that may write", async () => {
  const written = cloud("allowed");
  expect((await publishDraft()).number).toBe(7);
  expect(new Set(written)).toEqual(new Set(["Bearer write"]));
});

test("a refused write token says what to change", async () => {
  cloud("not-allowed");
  await expect(publishDraft()).rejects.toThrow("Allow PRs");
  restore();
  cloud("not-granted");
  await expect(publishDraft()).rejects.toThrow("GitHub App");
});
