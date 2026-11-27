/*
 * A stand-in for dbt Cloud that answers as its published API specification
 * describes (github.com/dbt-labs/dbt-cloud-openapi-spec, openapi-v2.yaml):
 * numeric statuses and states, `limit` and `offset` pagination ordered by id
 * unless `order_by` says otherwise, artifact paths as strings, and logs in a
 * run's steps. It is not the real service.
 */
const account = "42";

/** Run 1 is the oldest. The newest, run `count`, failed. */
const run = (id: number, count: number, related: string[]) => ({
  id,
  account_id: Number(account),
  job_id: 7,
  job_definition_id: 7,
  status: id === count ? 20 : 10,
  status_humanized: id === count ? "Error" : "Success",
  created_at: new Date(Date.UTC(2026, 0, 1, 0, id)).toISOString(),
  updated_at: new Date(Date.UTC(2026, 0, 1, 0, id)).toISOString(),
  started_at: new Date(Date.UTC(2026, 0, 1, 0, id)).toISOString(),
  finished_at: new Date(Date.UTC(2026, 0, 1, 0, id, 30)).toISOString(),
  ...(related.includes("trigger")
    ? { trigger: { cause: `cause of ${id}`, job_definition_id: 7 } }
    : {}),
  ...(related.includes("run_steps")
    ? {
        run_steps: [
          {
            index: 2,
            name: "Invoke dbt with `dbt build`",
            status: 20,
            run_id: id,
            account_id: 42,
            logs: "1 of 1 ERROR model orders",
          },
          {
            index: 1,
            name: "Clone git repository",
            status: 10,
            run_id: id,
            account_id: 42,
            logs: "Cloned.",
          },
        ],
      }
    : {}),
});

export function fakeCloud({ runs = 250, projects = 130 } = {}) {
  const requests: URL[] = [];
  const server = Bun.serve({
    port: 0,
    fetch(request) {
      const url = new URL(request.url);
      requests.push(url);
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 100);
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const related: string[] = JSON.parse(
        url.searchParams.get("include_related") ?? "[]",
      );
      const page = <T>(all: T[]) =>
        Response.json({
          data: all.slice(offset, offset + limit),
          extra: {
            pagination: {
              count: Math.min(limit, all.length - offset),
              total_count: all.length,
            },
          },
          status: { code: 200 },
        });
      const one = (data: unknown) =>
        Response.json({ data, status: { code: 200 } });
      const path = url.pathname.replace(/^\/api\/v[23]\/accounts\/42/, "");
      if (path === "/") return one({ id: 42, name: "Acme", state: 1 });
      if (path === "/projects/")
        return page(
          Array.from({ length: projects }, (_, index) => ({
            id: index + 1,
            name: `project ${index + 1}`,
            account_id: 42,
            state: 1,
            repository: {
              id: 1,
              remote_url: "git://github.com/acme/analytics.git",
            },
          })),
        );
      if (path === "/jobs/")
        return page([
          {
            id: 7,
            name: "Nightly",
            project_id: 1,
            account_id: 42,
            state: 1,
            description: null,
            schedule: {
              cron: "0 2 * * *",
              date: { type: "every_day" },
              time: { type: "at_exact_hours", hours: [2] },
            },
          },
        ]);
      if (path === "/runs/") {
        const all = Array.from({ length: runs }, (_, index) =>
          run(index + 1, runs, related),
        );
        if (url.searchParams.get("order_by") === "-id") all.reverse();
        return page(all);
      }
      const match = path.match(/^\/runs\/(\d+)\/(.*)$/);
      if (!match) return new Response("not found", { status: 404 });
      const id = Number(match[1]);
      if (match[2] === "") return one(run(id, runs, related));
      if (match[2] === "artifacts/")
        return one([
          "manifest.json",
          "run_results.json",
          "compiled/orders.sql",
        ]);
      if (match[2] === "cancel/" && request.method === "POST")
        return one({
          ...run(id, runs, []),
          status: 30,
          status_humanized: "Cancelled",
        });
      return new Response("not found", { status: 404 });
    },
  });
  return {
    requests,
    connection: {
      method: "cloud",
      baseUrl: `http://127.0.0.1:${server.port}`,
      accountId: account,
      apiToken: "token",
    },
    stop: () => server.stop(true),
  };
}
