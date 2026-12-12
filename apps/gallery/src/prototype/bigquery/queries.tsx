/* Query jobs: each run, or the same statement's runs added up. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { bytes, millis } from "../shared/format";
import {
  Choice,
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { Plot } from "../shared/plot";
import { ProfileView } from "../shared/profile";
import { CodePanel } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { oneLine, Pill, Tiles } from "../shared/records";
import { stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { access, onDemand } from "./access";
import { type Job, jobById, jobs, shortUser } from "./data";
import { dollars, queryCost } from "./money";
import { Change, Header, queryPath, sqlPath } from "./parts";
import { profileOf } from "./profile-data";
import { QueryList, slotTime, statusOf } from "./query-list";
import { SlotLoad } from "./slots";

const live = (job: Job) => job.status === "RUNNING" || job.status === "PENDING";

interface Group {
  sql: string;
  latest: string;
  runs: number;
  billed: number;
  slotMs: number;
  ms: number;
  users: Set<string>;
}

/** BigQuery gives equal statements one hash in `query_info.query_hashes`. */
function grouped(rows: readonly Job[]) {
  const groups = new Map<string, Group>();
  for (const job of rows) {
    const group = groups.get(job.sql) ?? {
      sql: job.sql,
      latest: job.id,
      runs: 0,
      billed: 0,
      slotMs: 0,
      ms: 0,
      users: new Set<string>(),
    };
    // Jobs come latest first, and only a finished one has stages to show.
    if (job.status === "DONE" && live(jobById.get(group.latest) as Job))
      group.latest = job.id;
    group.runs++;
    group.billed += job.billed;
    group.slotMs += job.slotMs;
    group.ms += job.ms;
    group.users.add(shortUser(job.user));
    groups.set(job.sql, group);
  }
  return [...groups.values()].sort((a, b) =>
    onDemand ? b.billed - a.billed : b.slotMs - a.slotMs,
  );
}

const groupFields: Field<Group>[] = [
  {
    id: "query",
    header: "Query",
    width: "minmax(260px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <code>{oneLine(item.sql)}</code>
        <small>{[...item.users].join(", ")}</small>
      </span>
    ),
  },
  { id: "runs", header: "Runs", width: "70px", cell: (item) => item.runs },
  {
    id: "average",
    header: "Average",
    width: "90px",
    cell: (item) => millis(item.ms / item.runs),
  },
  onDemand
    ? {
        id: "cost",
        header: "Total cost",
        width: "120px",
        cell: (item) => (
          <span className="rx-two">
            <span>{dollars(queryCost(item.billed))}</span>
            <small>{bytes(item.billed)}</small>
          </span>
        ),
      }
    : {
        id: "slots",
        header: "Total slot time",
        width: "120px",
        cell: (item) => slotTime(item.slotMs),
      },
];

const none = { text: "", user: "", source: "" };

export function Queries({ query }: { query: URLSearchParams }) {
  const wanted = query.get("show") ?? "";
  const [show, setShow] = useState(
    wanted === "running" || wanted === "failed" ? wanted : "all",
  );
  const asked = query.get("view");
  const [stored, setStored] = useRemembered("bq:view", "runs");
  const [handed, setHanded] = useState(asked);
  const view = handed ?? stored;
  const setView = (next: string) => {
    setHanded(null);
    setStored(next);
  };
  const [filters, setFilters] = useRemembered("bq:queries", none);
  const rows = jobs.filter(
    (job) =>
      (show === "all" ||
        (show === "running" ? live(job) : job.status === "ERROR")) &&
      (!filters.user || job.user === filters.user) &&
      (!filters.source || job.source === filters.source) &&
      `${job.id} ${job.sql}`.toLowerCase().includes(filters.text.toLowerCase()),
  );
  const groups = grouped(rows);
  const runPages = usePages("bq:runs", rows, JSON.stringify([show, filters]));
  const groupPages = usePages(
    "bq:groups",
    groups,
    JSON.stringify([show, filters]),
  );
  return (
    <>
      <Header art="performance" title="Queries" />
      <Toolbar>
        <Segments
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All" },
            {
              value: "running",
              label: "Running",
              tone: "running",
              count: jobs.filter(live).length,
            },
            { value: "failed", label: "Failed" },
          ]}
        />
        <Segments
          label="Group"
          value={view}
          onChange={setView}
          options={[
            { value: "runs", label: "Each run" },
            { value: "grouped", label: "Grouped" },
            { value: "slots", label: "Slot load" },
          ]}
        />
      </Toolbar>
      {view === "slots" ? (
        <SlotLoad />
      ) : (
        <>
          <Toolbar>
            <Search
              label="Search query text or job ID"
              value={filters.text}
              onChange={(text) => setFilters({ ...filters, text })}
            />
            {access === "own-jobs" ? null : (
              <Choice
                all="Any user"
                value={filters.user}
                options={unique(jobs.map((job) => job.user))}
                names={Object.fromEntries(
                  jobs.map((job) => [job.user, shortUser(job.user)]),
                )}
                onChange={(user) => setFilters({ ...filters, user })}
              />
            )}
            <Choice
              all="Any source"
              value={filters.source}
              options={unique(jobs.map((job) => job.source))}
              onChange={(source) => setFilters({ ...filters, source })}
            />
          </Toolbar>
          {access === "own-jobs" ? (
            <p className="bq-note">
              Only your own queries. Seeing everyone's needs the BigQuery
              Resource Viewer role.
            </p>
          ) : null}
          <Panel flush>
            {view === "runs" ? (
              <QueryList items={runPages.visible} />
            ) : (
              <RecordTable
                items={groupPages.visible}
                fields={groupFields}
                keyOf={(item) => item.sql}
                to={(item) => queryPath(item.latest)}
                minWidth={640}
              />
            )}
            {rows.length ? (
              view === "runs" ? (
                runPages.pager
              ) : (
                groupPages.pager
              )
            ) : (
              <Empty filtered onClear={() => setFilters(none)} />
            )}
          </Panel>
        </>
      )}
    </>
  );
}

/** How this run compares with the other runs of the same statement. */
function Compared({ item }: { item: Job }) {
  const runs = jobs
    .filter(
      (job) => job.sql === item.sql && job.status === "DONE" && !job.cacheHit,
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  if (runs.length < 3 || item.status !== "DONE" || item.cacheHit) return null;
  const middle = (values: number[]) =>
    [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
  const usual = middle(runs.map((job) => job.ms));
  const read = middle(runs.map((job) => job.processed));
  return (
    <>
      <p className="bq-usual">
        Usually {millis(usual)} and {bytes(read)}. This run took{" "}
        <b data-bad={item.ms > usual * 2}>{millis(item.ms)}</b> and read{" "}
        {bytes(item.processed)}.
      </p>
      <Plot
        title="Runs of this query"
        series={[
          { id: "ms", label: "Duration", show: millis },
          { id: "processed", label: "Bytes read", show: bytes },
        ]}
        points={runs.map((job) => ({
          id: job.id,
          at: job.at,
          values: { ms: job.ms, processed: job.processed },
          to: queryPath(job.id),
          note: shortUser(job.user),
        }))}
      />
    </>
  );
}

export function QueryPage({ item }: { item: Job }) {
  const [tone, label] = statusOf[item.status];
  const profile = item.status === "DONE" && !item.cacheHit && profileOf(item);
  return (
    <>
      <Header
        art="performance"
        title="Query"
        crumbs={[["Queries", "/queries"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>{stampSeconds(item.at)}</span>
            <span title={item.user}>{shortUser(item.user)}</span>
            <span>{item.source}</span>
            {onDemand ? null : (
              <button
                type="button"
                className="ax-link"
                onClick={() => go("/queries?view=slots")}
              >
                {item.reservation}
              </button>
            )}
            <code>{item.id}</code>
          </>
        }
        actions={
          live(item) ? (
            <Change
              icon="stop"
              label="Cancel query"
              title="Cancel this query?"
              description="BigQuery is asked to stop it. What it already read may still be billed."
            />
          ) : undefined
        }
      />
      {item.error ? (
        <pre className="rx-error" role="alert">
          {item.error.reason}: {item.error.message}
        </pre>
      ) : null}
      {[...(item.insights ?? []), ...(item.advice ? [item.advice] : [])].map(
        (text) => (
          <p className="bq-note" key={text}>
            {text}
          </p>
        ),
      )}
      <Tiles
        items={[
          { label: "Duration", value: millis(item.ms) },
          ...(item.status === "DONE"
            ? [
                ...(onDemand
                  ? [
                      {
                        label: "Cost",
                        value: item.cacheHit
                          ? "Free"
                          : dollars(queryCost(item.billed)),
                        note: item.cacheHit
                          ? "Answered from cache"
                          : `${bytes(item.billed)} billed`,
                      },
                    ]
                  : []),
                { label: "Processed", value: bytes(item.processed) },
                { label: "Slot time", value: slotTime(item.slotMs) },
                { label: "Rows", value: item.rows.toLocaleString("en") },
              ]
            : []),
        ]}
      />
      <Compared item={item} />
      <CodePanel title="Query" what="Query" text={item.sql}>
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => go(sqlPath(item.sql))}
        >
          Open in SQL
        </Button>
      </CodePanel>
      {profile ? (
        <Panel title="Execution graph">
          <ProfileView profile={profile} timeLabel="Slot time" />
        </Panel>
      ) : null}
    </>
  );
}
