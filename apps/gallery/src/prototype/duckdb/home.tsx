/* Overview: what failed, how full the instance is and what takes longest. */
import { Calm, FailingNow, type Failure } from "../shared/failures";
import { bytes, millis } from "../shared/format";
import { BriefList, Gauges } from "../shared/record-parts";
import { oneLine } from "../shared/records";
import { stamp } from "../shared/time";
import { go, IconButton } from "../shared/ui";
import { connection } from "./access";
import { history, type Run, sessions } from "./activity";
import {
  databases,
  memory,
  memoryUsed,
  spilled,
  temporaryFiles,
} from "./instance";
import { Header, runPath } from "./parts";

/** One card for each statement that failed, however often it was retried. */
function failures() {
  const bySql = new Map<string, Run[]>();
  for (const run of history.filter((item) => item.error))
    bySql.set(run.sql, [...(bySql.get(run.sql) ?? []), run]);
  return [...bySql.values()].map((runs): Failure => {
    const [latest] = runs as [Run, ...Run[]];
    return {
      id: latest.id,
      title: latest.error?.kind ?? "",
      streak: runs.length,
      cause: latest.error?.message.split("\n")[0] ?? "",
      detail: `${stamp(latest.at)} · ${oneLine(latest.sql).slice(0, 90)}`,
      strip: null,
      actions: (
        <IconButton
          icon="external"
          label="Open this run"
          onClick={() => go(runPath(latest.id))}
        />
      ),
      log: (latest.error?.message ?? "").split("\n"),
    };
  });
}

function Figures() {
  const size = databases.reduce((sum, item) => sum + item.size, 0);
  const wal = databases.reduce((sum, item) => sum + item.wal, 0);
  return (
    <Gauges
      items={[
        ...(connection === "quack"
          ? [
              {
                label: "Running on the server",
                value: sessions.length,
                path: "/queries?show=running",
              },
            ]
          : []),
        {
          label: "Memory",
          value: bytes(memoryUsed),
          note: `of ${bytes(memory.limit)}`,
          share: memoryUsed / memory.limit,
          path: "/storage",
        },
        ...(databases.length
          ? [
              {
                label: "On disk",
                value: bytes(size),
                note: wal ? `${bytes(wal)} in the WAL` : "WAL is empty",
                path: "/storage",
              },
            ]
          : []),
        ...(temporaryFiles.length
          ? [
              {
                label: "Spilled to disk",
                value: bytes(spilled),
                note: "in temporary files now",
                path: "/storage",
              },
            ]
          : []),
      ]}
    />
  );
}

function RunningNow() {
  return (
    <BriefList
      title="Running on the server"
      all={{ label: "All running", path: "/queries?show=running" }}
      items={sessions.map((item) => ({
        id: item.connectionId,
        path: "/queries?show=running",
        code: oneLine(item.sql),
        note: `Since ${stamp(item.startedAt)}`,
      }))}
    />
  );
}

function Slowest() {
  const rows = history
    .filter((item) => !item.error)
    .sort((a, b) => b.ms - a.ms)
    .filter((item, at, all) => all.findIndex((x) => x.sql === item.sql) === at)
    .slice(0, 5);
  const most = rows[0]?.ms ?? 1;
  return (
    <BriefList
      title="Slowest queries"
      all={{ label: "All queries", path: "/queries" }}
      items={rows.map((item) => ({
        id: item.id,
        path: runPath(item.id),
        code: oneLine(item.sql),
        note: stamp(item.at),
        figure: { text: millis(item.ms), share: item.ms / most },
      }))}
    />
  );
}

export function Home() {
  const failed = failures();
  return (
    <>
      <Header art="home" title="Overview" />
      {failed.length ? (
        <FailingNow
          title="Failed queries"
          total={failed.length}
          failures={failed}
          all={{
            label: "Show every failed run",
            path: "/queries?show=failed",
          }}
        />
      ) : (
        <Calm
          title="No query has failed"
          text="Every statement run through DSUI succeeded."
          action={{ label: "See queries", path: "/queries" }}
        />
      )}
      <Figures />
      <div className="rx-columns">
        {connection === "quack" ? <RunningNow /> : null}
        <Slowest />
      </div>
    </>
  );
}
