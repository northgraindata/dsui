/* Overview: what is broken, how loaded the server is and what costs most. */
import { Calm, FailingNow, type Failure } from "../shared/failures";
import { Plot } from "../shared/plot";
import { Row } from "../shared/row";
import { Strip } from "../shared/strip";
import { clock, stamp, stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import {
  errors,
  errorTotals,
  hours,
  patternByHash,
  patterns,
  processes,
} from "./activity";
import { CROWDED, tableByKey, tables } from "./catalog";
import { bytes, count, millis } from "./format";
import { type Issue, issues } from "./issues";
import {
  backups,
  detached,
  disks,
  mutations,
  replicas,
  replicaTrouble,
  server,
  viewFailures,
} from "./ops";
import { Bar, Change, Header, OpenButton, oneLine } from "./parts";

const hourMarks = (bad: boolean) =>
  hours.slice(-12).map((hour) => ({
    id: hour.at.getHours(),
    tone: bad && hour.failed > 20 ? "failed" : "success",
    tip: (
      <>
        <strong>{clock(hour.at)}</strong>
        <span>{hour.failed.toLocaleString("en")} failed queries</span>
      </>
    ),
  }));

function detailOf(issue: Issue) {
  if (issue.kind === "parts") {
    const fullest = Math.max(
      ...(tableByKey.get(CROWDED)?.partitions.map((item) => item.parts) ?? [0]),
    );
    const rejected = errorTotals.find(
      (item) => item.code === errors.parts.code,
    );
    return `${fullest.toLocaleString("en")} parts in one partition, limit ${server.throwAt.toLocaleString("en")} · ${rejected?.count.toLocaleString("en")} inserts rejected in 24 h`;
  }
  if (issue.kind === "mutation") {
    const mutation = mutations.find((item) => item.id === issue.id);
    return mutation
      ? `${mutation.id} · ${mutation.partsLeft} parts left · last failed ${stamp(mutation.failed?.at ?? mutation.created)}`
      : "";
  }
  if (issue.kind === "replica") {
    const replica = replicas.find((item) => item.table === issue.table);
    return replica
      ? `${replica.active} of ${replica.total} replicas active${replica.delay ? ` · ${millis(replica.delay * 1000)} behind` : ""}${replica.queue.length ? ` · ${replica.queue.length} in queue` : ""}`
      : "";
  }
  if (issue.kind === "view") {
    const view = viewFailures.find((item) => item.view === issue.table);
    return view
      ? `${view.count} failed runs on inserts into ${view.source} · ${stamp(view.at)}`
      : "";
  }
  return "";
}

const failureOf = (issue: Issue): Failure => ({
  id: issue.id,
  title: `${issue.label}: ${issue.table}`,
  streak: 0,
  cause: issue.cause,
  detail: detailOf(issue),
  strip:
    issue.kind === "parts" ? (
      <Strip marks={hourMarks(true)} summary="Failed queries, last 12 hours" />
    ) : null,
  actions: (
    <>
      <OpenButton path={issue.path} label={`Open ${issue.table}`} />
      {issue.kind === "mutation" ? (
        <Change
          iconOnly
          icon="stop"
          label="Kill mutation"
          title={`Kill ${issue.id}?`}
          description="ClickHouse stops the mutation. Parts it already rewrote stay changed."
        />
      ) : null}
    </>
  ),
  log: [issue.cause],
});

function Gauges() {
  const disk = disks[0] as (typeof disks)[number];
  const used = (disk.total - disk.free) / disk.total;
  const longest = processes[0]?.elapsed ?? 0;
  const cards = [
    {
      label: "Running queries",
      value: String(processes.length),
      note: `Longest ${millis(longest * 1000)}`,
      path: "/queries",
    },
    {
      label: "Memory",
      value: bytes(server.memoryUsed),
      note: `of ${bytes(server.memory)}`,
      share: server.memoryUsed / server.memory,
      path: "/queries",
    },
    {
      label: `Disk ${disk.name}`,
      value: `${Math.round(used * 100)}%`,
      note: `${bytes(disk.free)} free`,
      share: used,
      path: "/storage",
    },
    {
      label: "Replication",
      value: replicaTrouble.length
        ? `${replicaTrouble.length} of ${replicas.length}`
        : "In sync",
      note: replicaTrouble.length
        ? "replicas need attention"
        : `${replicas.length} replicated tables`,
      path: "/cluster",
    },
  ];
  return (
    <div className="ck-gauges">
      {cards.map((card) => (
        <button type="button" key={card.label} onClick={() => go(card.path)}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
          <small>{card.note}</small>
          {card.share === undefined ? null : (
            <Bar
              share={card.share}
              tone={card.share > 0.85 ? "warn" : "accent"}
              label={`${Math.round(card.share * 100)}% used`}
            />
          )}
        </button>
      ))}
    </div>
  );
}

export function Home() {
  const costly = [...patterns]
    .sort((a, b) => b.runs * b.p50 - a.runs * a.p50)
    .slice(0, 5);
  const top = Math.max(...costly.map((item) => item.runs * item.p50));
  const disk = disks[0] as (typeof disks)[number];
  const failedBackup = backups.find((item) => item.status === "BACKUP_FAILED");
  const also = [
    ...issues.slice(3).map((item) => ({
      label: `${item.label}: ${item.table}`,
      path: item.path,
    })),
    ...((disk.total - disk.free) / disk.total > 0.85
      ? [{ label: `Disk ${disk.name} is over 85% full`, path: "/storage" }]
      : []),
    ...(failedBackup
      ? [{ label: `Backup ${failedBackup.id} failed`, path: "/storage" }]
      : []),
    ...(detached.length
      ? [{ label: `${detached.length} detached parts`, path: "/storage" }]
      : []),
  ];
  return (
    <>
      <Header art="home" title="Overview" />
      {issues.length ? (
        <FailingNow
          total={issues.length}
          failures={issues.map(failureOf)}
          all={{
            label: `Show all ${issues.length} in Tables`,
            path: "/tables?show=all",
          }}
          also={also}
        />
      ) : (
        <Calm
          title="Nothing is failing"
          text="No stuck mutations, rejected inserts, lagging replicas, or failed views and dictionaries."
          action={{
            label: "See running queries",
            path: "/queries?show=running",
          }}
        />
      )}
      <Gauges />
      <Plot
        title="Last 24 hours"
        fill
        series={[
          { id: "queries", label: "Queries", show: count },
          { id: "failed", label: "Failed", show: count },
          { id: "p95", label: "p95 duration", show: millis },
          { id: "inserted", label: "Inserted rows", show: count },
        ]}
        points={hours.map((hour) => ({
          id: String(hour.at.getTime()),
          at: hour.at,
          values: {
            queries: hour.queries,
            failed: hour.failed,
            p95: hour.p95,
            inserted: hour.inserted,
          },
          to: "/queries?view=runs",
          note: `Hour ending ${stampSeconds(hour.at)}`,
        }))}
      />
      <div className="ck-columns">
        <Panel
          title="Running now"
          aside={
            <button
              type="button"
              className="ax-link"
              onClick={() => go("/queries?show=running")}
            >
              All running
            </button>
          }
          flush
        >
          <div className="ax-table ck-now" data-dsui-scroll>
            {processes.slice(0, 5).map((item) => (
              <Row key={item.id} to={`/queries/patterns/${item.hash}`}>
                <span className="ck-elapsed">
                  {millis(item.elapsed * 1000)}
                </span>
                <span className="ck-two">
                  <code>
                    {oneLine(patternByHash.get(item.hash)?.sample ?? "")}
                  </code>
                  <small>
                    {item.user} · {bytes(item.memory)}
                  </small>
                </span>
              </Row>
            ))}
          </div>
        </Panel>
        <Panel
          title="Most server time, 24 h"
          aside={
            <button
              type="button"
              className="ax-link"
              onClick={() => go("/queries?view=grouped")}
            >
              All queries
            </button>
          }
          flush
        >
          <div className="ax-table ck-costly" data-dsui-scroll>
            {costly.map((item) => (
              <Row key={item.hash} to={`/queries/patterns/${item.hash}`}>
                <span className="ck-two">
                  <code>{oneLine(item.sample)}</code>
                  <small>
                    {item.user} · {count(item.runs)} runs
                  </small>
                </span>
                <span className="ck-two ck-right">
                  <strong>{millis(item.runs * item.p50)}</strong>
                  <Bar
                    share={(item.runs * item.p50) / top}
                    label="Share of the largest"
                  />
                </span>
              </Row>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
