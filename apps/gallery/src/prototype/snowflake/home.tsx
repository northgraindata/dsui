/* Overview: what failed, what the account spends and what runs. */
import { Calm, FailingNow, type Failure } from "../shared/failures";
import { bytes, count, millis } from "../shared/format";
import { Plot } from "../shared/plot";
import { BriefList, Gauges } from "../shared/record-parts";
import { oneLine } from "../shared/records";
import { Strip } from "../shared/strip";
import { stamp } from "../shared/time";
import { go, IconButton } from "../shared/ui";
import { access } from "./access";
import { credits, queries, storage, warehouses } from "./data";
import { type Issue, issues } from "./issues";
import { Header, queryPath } from "./parts";

const failureOf = (issue: Issue): Failure => ({
  id: issue.id,
  title: issue.title,
  streak: issue.history?.filter((ok) => !ok).length ?? 1,
  cause: issue.cause.split("\n")[0] ?? "",
  detail: issue.detail,
  strip: issue.history ? (
    <Strip
      empty="No runs"
      summary={`Last ${issue.history.length} runs`}
      marks={issue.history.map((ok, at) => ({
        id: String(at),
        tone: ok ? "success" : "failed",
        tip: <strong>{ok ? "Succeeded" : "Failed"}</strong>,
      }))}
    />
  ) : null,
  actions: (
    <IconButton icon="external" label="Open" onClick={() => go(issue.path)} />
  ),
  log: issue.cause.split("\n"),
});

function Figures() {
  const week = credits.slice(-7).reduce((sum, day) => sum + day.compute, 0);
  const queued = warehouses.reduce((sum, item) => sum + item.queued, 0);
  const stored = storage.reduce((sum, item) => sum + item.bytes, 0);
  const started = warehouses.filter(
    (item) => item.state !== "SUSPENDED",
  ).length;
  return (
    <Gauges
      items={[
        {
          label: "Warehouses running",
          value: started,
          note: `of ${warehouses.length}`,
          path: "/compute",
        },
        {
          label: "Queued queries",
          value: queued,
          note: queued ? "waiting for a warehouse" : "Nothing is waiting",
          path: "/queries?show=running",
        },
        ...(access === "no-usage"
          ? []
          : [
              {
                label: "Credits, 7 days",
                value: count(Math.round(week)),
                note: "up to 3 hours behind",
                path: "/cost",
              },
              {
                label: "Storage",
                value: bytes(stored),
                note: `${storage.length} databases`,
                path: "/cost",
              },
            ]),
      ]}
    />
  );
}

export function Home() {
  const done = queries.filter((q) => q.status === "SUCCESS");
  const slowest = [...done]
    .sort((a, b) => b.ms - a.ms)
    .filter(
      (q, at, list) => list.findIndex((other) => other.sql === q.sql) === at,
    )
    .slice(0, 5);
  const most = slowest[0]?.ms ?? 1;
  return (
    <>
      <Header art="home" title="Overview" />
      {issues.length ? (
        <FailingNow
          total={issues.length}
          failures={issues.slice(0, 3).map(failureOf)}
          all={{ label: "See transformation", path: "/transformation" }}
          also={issues
            .slice(3)
            .map((issue) => ({ label: issue.title, path: issue.path }))}
        />
      ) : (
        <Calm
          title="Nothing is failing"
          text="No failing tasks, dynamic tables, pipes or streams, and no queued queries."
          action={{ label: "See queries", path: "/queries" }}
        />
      )}
      <Figures />
      {access === "no-usage" ? null : (
        <Plot
          title="Compute credits, last 30 days"
          fill
          series={[
            {
              id: "credits",
              label: "Credits",
              show: (v) => count(Math.round(v)),
            },
          ]}
          points={credits.map((day) => ({
            id: String(day.day.getTime()),
            at: day.day,
            values: { credits: day.compute },
            to: "/cost",
            note: stamp(day.day),
          }))}
        />
      )}
      <div className="rx-columns">
        <BriefList
          title="Running and queued"
          all={{ label: "All running", path: "/queries?show=running" }}
          items={queries
            .filter((q) => q.status === "RUNNING" || q.status === "QUEUED")
            .slice(0, 5)
            .map((q) => ({
              id: q.id,
              path: queryPath(q.id),
              code: oneLine(q.sql),
              note: `${q.status === "QUEUED" ? "Queued" : "Running"} ${millis(q.ms)} · ${q.user} · ${q.warehouse}`,
            }))}
        />
        <BriefList
          title="Slowest queries today"
          all={{ label: "All queries", path: "/queries" }}
          items={slowest.map((q) => ({
            id: q.id,
            path: queryPath(q.id),
            code: oneLine(q.sql),
            note: `${q.user} · ${q.warehouse}`,
            figure: { text: millis(q.ms), share: q.ms / most },
          }))}
        />
      </div>
    </>
  );
}
