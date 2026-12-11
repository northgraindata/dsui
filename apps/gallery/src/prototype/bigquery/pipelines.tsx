/*
 * Everything that moves data on a schedule or on arrival: scheduled queries,
 * data transfers and load jobs, first on one clock and then one by one.
 */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { bytes, count, millis } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { Empty, usePages } from "../shared/list";
import { LoadData } from "../shared/load-data";
import { CodePanel } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Pill, Tiles } from "../shared/records";
import { RowControls } from "../shared/row";
import { Strip } from "../shared/strip";
import { ago, NOW, stamp } from "../shared/time";
import { useTip } from "../shared/tip";
import { go, Panel, Tabs } from "../shared/ui";
import { READ_ONLY, readOnly } from "./access";
import { items } from "./catalog-data";
import { Change, Header, objectPath } from "./parts";
import {
  bucketFiles,
  type Config,
  failing,
  loads,
  type Run,
  scheduledQueries,
  transfers,
} from "./pipeline-data";

const stateOf = (item: Config): [tone: string, label: string] =>
  !item.enabled
    ? ["none", "Paused"]
    : failing(item)
      ? ["failed", "Failed"]
      : ["success", "Succeeded"];

const history = (runs: readonly Run[]) => (
  <Strip
    summary={`Last ${runs.length} runs`}
    marks={[...runs].reverse().map((run, at) => ({
      id: at,
      tone: run.ok ? "success" : "failed",
      tip: (
        <>
          <strong>{run.ok ? "Succeeded" : "Failed"}</strong>
          <span>{stamp(run.at)}</span>
        </>
      ),
    }))}
  />
);

function Actions({ item, iconOnly }: { item: Config; iconOnly?: boolean }) {
  return (
    <>
      {item.enabled ? (
        <Change
          iconOnly={iconOnly}
          icon="pause"
          label="Pause schedule"
          title={`Pause ${item.name}?`}
          description="No more runs start until it is resumed."
        />
      ) : (
        <Change
          iconOnly={iconOnly}
          icon="play"
          label="Resume schedule"
          title={`Resume ${item.name}?`}
          description="It runs on its schedule again."
        />
      )}
      <Change
        iconOnly={iconOnly}
        icon="bolt"
        label="Run now"
        title={`Run ${item.name} now?`}
        description={
          item.kind === "query"
            ? "Starts the query with today as @run_date. It is billed like any query."
            : "Starts a transfer run for today."
        }
      />
    </>
  );
}

const configFields: Field<Config>[] = [
  {
    id: "name",
    header: "Name",
    width: "minmax(230px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>
          {item.kind === "query"
            ? `Into ${item.destination}`
            : `${item.source} into ${item.destination}`}
        </small>
      </span>
    ),
  },
  {
    id: "state",
    header: "Last run",
    width: "110px",
    cell: (item) => {
      const [tone, label] = stateOf(item);
      return <Pill tone={tone} label={label} />;
    },
  },
  {
    id: "history",
    header: "History",
    width: "220px",
    cell: (item) => history(item.runs),
  },
  {
    id: "schedule",
    header: "Schedule",
    width: "170px",
    cell: (item) => (
      <span className="rx-two">
        <span>{item.schedule}</span>
        <small>{item.enabled ? `Next ${stamp(item.next)}` : "Paused"}</small>
      </span>
    ),
  },
  {
    id: "actions",
    width: "76px",
    cell: (item) => (
      <RowControls>
        <Actions item={item} iconOnly />
      </RowControls>
    ),
  },
];

function Configs({ list }: { list: Config[] }) {
  return (
    <Panel flush>
      <RecordTable
        items={[...list].sort(
          (a, b) => Number(failing(b)) - Number(failing(a)),
        )}
        fields={configFields}
        keyOf={(item) => item.id}
        to={(item) => `/pipelines/${item.id}`}
        minWidth={900}
      />
    </Panel>
  );
}

function Loads() {
  const [failedOnly, setFailedOnly] = useState(false);
  const rows = failedOnly ? loads.filter((load) => load.error) : loads;
  const { visible, pager } = usePages("bq:loads", rows, String(failedOnly));
  return (
    <Panel flush>
      <RecordTable
        items={visible}
        fields={[
          {
            id: "at",
            header: "Started",
            width: "130px",
            cell: (load) => stamp(load.at),
          },
          {
            id: "file",
            header: "File",
            width: "minmax(280px, 1fr)",
            cell: (load) => (
              <span className="rx-two">
                <code title={load.file}>{load.file}</code>
                {load.error ? <em>{load.error}</em> : null}
              </span>
            ),
          },
          {
            id: "table",
            header: "Into",
            width: "200px",
            cell: (load) => (
              <code className="rx-engine">
                {load.table.split(".").slice(1).join(".")}
              </code>
            ),
          },
          {
            id: "rows",
            header: "Rows",
            width: "90px",
            cell: (load) => (load.error ? "-" : count(load.rows)),
          },
          {
            id: "size",
            header: "Size",
            width: "90px",
            cell: (load) => bytes(load.bytes),
          },
        ]}
        keyOf={(load) => load.id}
        minWidth={840}
      />
      {rows.length ? (
        pager
      ) : (
        <Empty filtered onClear={() => setFailedOnly(false)} />
      )}
    </Panel>
  );
}

const source = {
  files: bucketFiles,
  root: "",
  rootLabel: "Cloud Storage",
  placeholder: "Choose below, or type gs://bucket/path",
  accepts: (path: string) =>
    /\.(csv|parquet|json|avro|orc)(\.gz)?$/i.test(path),
  describe: () => [
    { name: "order_id", type: "INT64" },
    { name: "customer_id", type: "INT64" },
    { name: "order_date", type: "DATE" },
    { name: "status", type: "STRING" },
  ],
  exists: (path: string) => bucketFiles.some((file) => file.path === path),
  missing: (path: string) => `Not found: ${path}`,
};

const DAY = 24 * 60;
const AHEAD = 6 * 60;

/** Where a moment falls on the clock, from a day ago to six hours ahead. */
const place = (at: Date) =>
  ((at.getTime() - NOW.getTime()) / 60_000 + DAY) / (DAY + AHEAD);

function Timeline() {
  const tip = useTip();
  const lanes = [
    ...[...transfers, ...scheduledQueries].map((item) => ({
      name: item.name,
      path: `/pipelines/${item.id}`,
      next: item.enabled ? item.next : undefined,
      runs: item.runs.map((run) => ({ at: run.at, ok: run.ok })),
    })),
    ...[...new Set(loads.map((load) => load.table))].map((table) => ({
      name: `Load into ${table.split(".").slice(1).join(".")}`,
      path: objectPath(table),
      next: undefined,
      runs: loads
        .filter((load) => load.table === table)
        .map((load) => ({ at: load.at, ok: !load.error })),
    })),
  ];
  return (
    <Panel title="Last 24 hours and what comes next">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only hides the tooltip */}
      <div className="bq-timeline" onMouseLeave={tip.hide}>
        {lanes
          .filter((lane) =>
            [...lane.runs.map((run) => run.at), lane.next].some(
              (at) => at && place(at) >= 0 && place(at) <= 1,
            ),
          )
          .map((lane) => (
            <div className="bq-lane" key={lane.name}>
              <button type="button" onClick={() => go(lane.path)}>
                {lane.name}
              </button>
              <span>
                <i
                  className="bq-now"
                  style={{ left: `${place(NOW) * 100}%` }}
                />
                {[
                  ...lane.runs,
                  ...(lane.next ? [{ at: lane.next, ok: undefined }] : []),
                ]
                  .filter((run) => place(run.at) >= 0 && place(run.at) <= 1)
                  .map((run) => {
                    const label =
                      run.ok === undefined
                        ? "Next run"
                        : run.ok
                          ? "Succeeded"
                          : "Failed";
                    return (
                      <button
                        type="button"
                        className="bq-run"
                        key={run.at.getTime()}
                        aria-label={`${lane.name}, ${label}, ${stamp(run.at)}`}
                        data-state={
                          run.ok === undefined
                            ? "next"
                            : run.ok
                              ? "ok"
                              : "failed"
                        }
                        style={{ left: `${place(run.at) * 100}%` }}
                        onClick={() => go(lane.path)}
                        onMouseEnter={(event) =>
                          tip.show(
                            event,
                            <>
                              <strong>{label}</strong>
                              <span>{stamp(run.at)}</span>
                            </>,
                          )
                        }
                      />
                    );
                  })}
              </span>
            </div>
          ))}
        <div className="bq-lane bq-axis" aria-hidden="true">
          <span />
          <span>
            <small style={{ left: 0 }}>{stamp(ago(DAY))}</small>
            <small style={{ left: `${place(NOW) * 100}%` }}>Now</small>
          </span>
        </div>
      </div>
      {tip.node}
    </Panel>
  );
}

const datasets = [
  ...new Set(items.map((item) => `${item.project}.${item.dataset}`)),
].sort();

export function Pipelines({ query }: { query: URLSearchParams }) {
  const [tab, setTab] = useState(
    query.get("tab") === "Load jobs" ? "Load jobs" : "Schedules",
  );
  const [loading, setLoading] = useState(false);
  return (
    <>
      <Header
        art="lineage"
        title="Pipelines"
        actions={
          <Button
            type="button"
            aria-disabled={readOnly}
            title={readOnly ? READ_ONLY : undefined}
            onClick={() => (readOnly ? undefined : setLoading(true))}
          >
            <Glyph name="plus" />
            Load data
          </Button>
        }
      />
      <Timeline />
      <Tabs tabs={["Schedules", "Load jobs"]} value={tab} onChange={setTab} />
      {tab === "Schedules" ? (
        <Configs list={[...transfers, ...scheduledQueries]} />
      ) : (
        <Loads />
      )}
      {loading ? (
        <LoadData
          source={source}
          schemas={datasets}
          initialSchema="acme-analytics.sandbox"
          qualify={(dataset, table) => `${dataset}.${table}`}
          cost="Load jobs are free on the shared slot pool."
          onClose={() => setLoading(false)}
        />
      ) : null}
    </>
  );
}

export function ConfigPage({ item }: { item: Config }) {
  const query = item.kind === "query";
  const [tab, setTab] = useState("Runs");
  const [tone, label] = stateOf(item);
  return (
    <>
      <Header
        art={query ? "lineage" : "artifacts"}
        title={item.name}
        crumbs={[["Pipelines", "/pipelines"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>{item.schedule}</span>
            <span>
              {item.source} into {item.destination}
            </span>
          </>
        }
        actions={<Actions item={item} />}
      />
      {failing(item) && item.error ? (
        <pre className="rx-error" role="alert">
          {item.error}
        </pre>
      ) : null}
      <Tiles
        items={[
          {
            label: "Next run",
            value: item.enabled ? stamp(item.next) : "Paused",
          },
          {
            label: "Last success",
            value: stamp(
              (item.runs.find((run) => run.ok) ?? (item.runs[0] as Run)).at,
            ),
          },
        ]}
      />
      {query ? (
        <Tabs tabs={["Runs", "Query"]} value={tab} onChange={setTab} />
      ) : null}
      {tab === "Query" && item.sql ? (
        <CodePanel title="Query" what="Query" text={item.sql} tall />
      ) : (
        <Panel flush>
          <RecordTable
            items={item.runs}
            fields={[
              {
                id: "state",
                header: "Result",
                width: "130px",
                cell: (run) => (
                  <Pill
                    tone={run.ok ? "success" : "failed"}
                    label={run.ok ? "Succeeded" : "Failed"}
                  />
                ),
              },
              {
                id: "at",
                header: "Started",
                width: "minmax(160px, 1fr)",
                cell: (run) => stamp(run.at),
              },
              {
                id: "ms",
                header: "Duration",
                width: "110px",
                cell: (run) => millis(run.ms),
              },
            ]}
            keyOf={(run) => String(run.at.getTime())}
            minWidth={460}
          />
        </Panel>
      )}
    </>
  );
}
