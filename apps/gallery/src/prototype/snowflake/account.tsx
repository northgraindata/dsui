/* Warehouses, what the account spends and how it is set. */
import { Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { bytes, count, millis } from "../shared/format";
import {
  Choice,
  Empty,
  Search,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { Plot } from "../shared/plot";
import { BriefList } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Bar, Dot, oneLine, Pill, Tiles } from "../shared/records";
import { RowControls } from "../shared/row";
import { SettingsList } from "../shared/settings-list";
import { stamp } from "../shared/time";
import { Panel, Tabs } from "../shared/ui";
import { access } from "./access";
import { type Monitor, monitors, type Pool, pools } from "./account-data";
import {
  credits,
  loadOf,
  parameters,
  queries,
  sizes,
  storage,
  type Warehouse,
  warehouses,
} from "./data";
import { Change, Header, queryPath, warehousePath } from "./parts";
import { QueryList } from "./query-list";

const stateOf = (item: Warehouse): [tone: string, label: string] => {
  if (item.queued) return ["up_for_retry", "Queueing"];
  if (item.state === "SUSPENDED") return ["none", "Suspended"];
  return ["success", "Running"];
};

const suspendText = (seconds: number) =>
  seconds ? millis(seconds * 1000) : "Never";

function Power({ item, iconOnly }: { item: Warehouse; iconOnly?: boolean }) {
  return item.state === "SUSPENDED" ? (
    <Change
      iconOnly={iconOnly}
      icon="play"
      label="Resume"
      title={`Resume ${item.name}?`}
      description="It starts using credits."
    />
  ) : (
    <Change
      iconOnly={iconOnly}
      icon="pause"
      label="Suspend"
      title={`Suspend ${item.name}?`}
      description="Running statements finish; new ones resume it if auto resume is on."
    />
  );
}

const fields: Field<Warehouse>[] = [
  {
    id: "dot",
    width: "8px",
    cell: (item) => <Dot tone={stateOf(item)[0]} label={stateOf(item)[1]} />,
  },
  {
    id: "name",
    header: "Warehouse",
    width: "minmax(200px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>
          {item.size}
          {item.clusters[1] > 1 ? ` · up to ${item.clusters[1]} clusters` : ""}
        </small>
      </span>
    ),
  },
  {
    id: "state",
    header: "State",
    width: "100px",
    cell: (item) => stateOf(item)[1],
  },
  {
    id: "running",
    header: "Running",
    width: "76px",
    cell: (item) => item.running || "-",
  },
  {
    id: "queued",
    header: "Queued",
    width: "70px",
    cell: (item) =>
      item.queued ? <span className="rx-bad">{item.queued}</span> : "-",
  },
  {
    id: "suspend",
    header: "Auto suspend",
    width: "104px",
    cell: (item) => suspendText(item.autoSuspend),
  },
  {
    id: "actions",
    width: "40px",
    cell: (item) => (
      <RowControls>
        <Power item={item} iconOnly />
      </RowControls>
    ),
  },
];

function Warehouses() {
  const [filters, setFilters] = useRemembered("sf:warehouses", {
    text: "",
    size: "",
  });
  const rows = warehouses
    .filter(
      (item) =>
        (!filters.size || item.size === filters.size) &&
        item.name.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort(
      (a, b) =>
        b.queued - a.queued ||
        Number(a.state === "SUSPENDED") - Number(b.state === "SUSPENDED") ||
        a.name.localeCompare(b.name),
    );
  const { visible, pager } = usePages(
    "sf:warehouses",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Toolbar>
        <Search
          label="Search warehouses"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any size"
          value={filters.size}
          options={unique(warehouses.map((w) => w.size))}
          onChange={(size) => setFilters({ ...filters, size })}
        />
      </Toolbar>
      <Panel flush>
        <RecordTable
          className="sf-warehouses"
          items={visible}
          fields={fields}
          keyOf={(item) => item.name}
          to={(item) => warehousePath(item.name)}
          minWidth={720}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty filtered onClear={() => setFilters({ text: "", size: "" })} />
        )}
      </Panel>
    </>
  );
}

const poolState: Record<Pool["state"], [string, string]> = {
  ACTIVE: ["success", "Active"],
  SUSPENDED: ["none", "Suspended"],
  RESIZING: ["running", "Resizing"],
};

const poolFields: Field<Pool>[] = [
  {
    id: "dot",
    width: "8px",
    cell: (item) => (
      <Dot tone={poolState[item.state][0]} label={poolState[item.state][1]} />
    ),
  },
  {
    id: "name",
    header: "Compute pool",
    width: "minmax(200px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>{item.family}</small>
      </span>
    ),
  },
  {
    id: "state",
    header: "State",
    width: "100px",
    cell: (item) => poolState[item.state][1],
  },
  {
    id: "nodes",
    header: "Nodes",
    width: "170px",
    cell: (item) => (
      <span className="rx-two">
        <span>
          {item.nodes[0]} active, {item.nodes[1]} idle
        </span>
        <small>
          {item.limits[0]} to {item.limits[1]} allowed
        </small>
      </span>
    ),
  },
  {
    id: "suspend",
    header: "Auto suspend",
    width: "110px",
    cell: (item) => suspendText(item.autoSuspend),
  },
  {
    id: "actions",
    width: "40px",
    cell: (item) => (
      <RowControls>
        {item.state === "SUSPENDED" ? (
          <Change
            iconOnly
            icon="play"
            label="Resume pool"
            title={`Resume ${item.name}?`}
            description="Its nodes start and use credits."
          />
        ) : (
          <Change
            iconOnly
            icon="pause"
            label="Suspend pool"
            title={`Suspend ${item.name}?`}
            description="Whatever runs on this pool stops."
          />
        )}
      </RowControls>
    ),
  },
];

export function Compute() {
  const [tab, setTab] = useState("Warehouses");
  return (
    <>
      <Header art="automation" title="Compute" />
      <Tabs
        tabs={["Warehouses", "Compute pools"]}
        value={tab}
        onChange={setTab}
      />
      {tab === "Warehouses" ? (
        <Warehouses />
      ) : (
        <Panel flush>
          <RecordTable
            className="sf-pools"
            items={pools}
            fields={poolFields}
            keyOf={(item) => item.name}
            minWidth={720}
          />
        </Panel>
      )}
    </>
  );
}

const triggerNames = {
  NOTIFY: "notify",
  SUSPEND: "suspend",
  SUSPEND_IMMEDIATE: "suspend and cancel",
};

const monitorFields: Field<Monitor>[] = [
  {
    id: "name",
    header: "Monitor",
    width: "minmax(180px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>{item.warehouses.join(", ")}</small>
      </span>
    ),
  },
  {
    id: "used",
    header: "Used of quota",
    width: "minmax(190px, 1fr)",
    cell: (item) => {
      const share = item.used / item.quota;
      return (
        <span className="rx-two">
          <span>
            {count(item.used)} of {count(item.quota)} ·{" "}
            {item.frequency.toLowerCase()}
          </span>
          <Bar
            share={share}
            tone={share > 0.9 ? "warn" : "accent"}
            label={`${Math.round(share * 100)}% of the quota`}
          />
        </span>
      );
    },
  },
  {
    id: "triggers",
    header: "Then",
    width: "minmax(200px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        {item.triggers.map(([action, at]) => (
          <small key={`${action}-${at}`}>
            At {at}%: {triggerNames[action]}
          </small>
        ))}
      </span>
    ),
  },
];

/** Only the monitors the role was granted anything on are listed. */
function Monitors() {
  return (
    <Panel title="Resource monitors" flush>
      <RecordTable
        className="sf-monitors"
        items={monitors}
        fields={monitorFields}
        keyOf={(item) => item.name}
        minWidth={620}
      />
    </Panel>
  );
}

export function WarehousePage({ item }: { item: Warehouse }) {
  const [size, setSize] = useState<string>(item.size);
  const [suspend, setSuspend] = useState(String(item.autoSuspend));
  const own = queries.filter((q) => q.warehouse === item.name).slice(0, 10);
  return (
    <>
      <Header
        art="automation"
        title={item.name}
        crumbs={[["Compute", "/compute"]]}
        meta={<Pill tone={stateOf(item)[0]} label={stateOf(item)[1]} />}
        actions={<Power item={item} />}
      />
      <Tiles
        items={[
          { label: "Running", value: item.running },
          { label: "Queued", value: item.queued },
          {
            label: "Clusters",
            value: `${item.clusters[0]} to ${item.clusters[1]}`,
          },
          ...(access === "no-usage"
            ? []
            : [{ label: "Credits, 30 days", value: count(item.credits30d) }]),
        ]}
      />
      <Plot
        title="Load, last 24 hours"
        fill
        series={[
          { id: "running", label: "Running", show: (v) => v.toFixed(1) },
          { id: "queued", label: "Queued", show: (v) => v.toFixed(1) },
        ]}
        points={loadOf(item).map((point) => ({
          id: String(point.at.getTime()),
          at: point.at,
          values: { running: point.running, queued: point.queued },
          to: warehousePath(item.name),
          note: stamp(point.at),
        }))}
      />
      <Panel title="Size and suspension">
        <div className="sf-change">
          <div className="ax-field">
            <span>Size</span>
            <Select
              ariaLabel="Size"
              value={size}
              onValueChange={setSize}
              options={sizes.map((value) => ({ value, label: value }))}
            />
          </div>
          <Change
            icon="check"
            label="Resize"
            title={`Resize ${item.name} to ${size}?`}
            description="A larger size uses more credits for every second it runs. Running statements keep the old size."
          />
          <label className="ax-field">
            <span>Auto suspend after, seconds</span>
            <input
              value={suspend}
              inputMode="numeric"
              onChange={(event) => setSuspend(event.target.value)}
            />
          </label>
          <Change
            icon="check"
            label="Set auto suspend"
            title={`Set auto suspend of ${item.name}?`}
            description={
              suspend === "0"
                ? "It will never suspend by itself and keeps using credits."
                : `It suspends after ${suspend} seconds without work.`
            }
          />
        </div>
      </Panel>
      <Panel title="Latest queries" flush>
        <QueryList items={own} />
      </Panel>
    </>
  );
}

export function Cost() {
  if (access === "no-usage")
    return (
      <>
        <Header art="partitions" title="Cost & usage" />
        <Panel>
          <div className="sf-empty">
            <h2>This role cannot read account usage</h2>
            <p>An administrator can allow it:</p>
            <code>
              GRANT IMPORTED PRIVILEGES ON DATABASE SNOWFLAKE TO ROLE your_role;
            </code>
          </div>
        </Panel>
        <Monitors />
      </>
    );
  const total = warehouses.reduce((sum, item) => sum + item.credits30d, 0);
  const largest = Math.max(...warehouses.map((item) => item.credits30d));
  const slow = [...queries]
    .filter((q) => q.status === "SUCCESS")
    .sort((a, b) => b.ms - a.ms)
    .filter(
      (q, at, list) => list.findIndex((other) => other.sql === q.sql) === at,
    )
    .slice(0, 6);
  return (
    <>
      <Header art="partitions" title="Cost & usage" />
      <Plot
        title="Compute credits, last 30 days · up to 3 hours behind"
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
      <Monitors />
      <div className="rx-columns">
        <Panel title={`Credits by warehouse, 30 days · ${count(total)}`} flush>
          <RecordTable
            items={[...warehouses].sort((a, b) => b.credits30d - a.credits30d)}
            fields={[
              {
                id: "name",
                width: "minmax(0, 1fr)",
                cell: (item) => <strong>{item.name}</strong>,
              },
              {
                id: "bar",
                width: "minmax(80px, 1fr)",
                cell: (item) => (
                  <Bar
                    share={item.credits30d / largest}
                    label="Share of the largest"
                  />
                ),
              },
              {
                id: "credits",
                width: "70px",
                cell: (item) => (
                  <span className="rx-right">{count(item.credits30d)}</span>
                ),
              },
            ]}
            keyOf={(item) => item.name}
            to={(item) => warehousePath(item.name)}
            headless
          />
        </Panel>
        <Panel title="Storage by database" flush>
          <RecordTable
            items={storage}
            fields={[
              {
                id: "name",
                header: "Database",
                width: "minmax(0, 1fr)",
                cell: (item) => <strong>{item.database}</strong>,
              },
              {
                id: "bytes",
                header: "Active",
                width: "100px",
                cell: (item) => bytes(item.bytes),
              },
              {
                id: "failsafe",
                header: "Fail-safe",
                width: "100px",
                cell: (item) => bytes(item.failsafe),
              },
            ]}
            keyOf={(item) => item.database}
          />
        </Panel>
      </div>
      <BriefList
        title="Slowest queries"
        all={{ label: "All queries", path: "/queries" }}
        items={slow.map((q) => ({
          id: q.id,
          path: queryPath(q.id),
          code: oneLine(q.sql),
          note: `${q.user} · ${q.warehouse}`,
          figure: { text: millis(q.ms), share: q.ms / (slow[0]?.ms ?? 1) },
        }))}
      />
    </>
  );
}

export function Settings() {
  return (
    <>
      <Header art="deployment" title="Settings" />
      <SettingsList id="sf" settings={parameters} />
    </>
  );
}
