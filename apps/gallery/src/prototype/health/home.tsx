/* Service health: what is down, and how every service has been. */
import { useState } from "react";
import { Art } from "../shared/art";
import { Calm, FailingNow, type Failure } from "../shared/failures";
import { Search, Segments, Toolbar } from "../shared/list";
import { Gauges } from "../shared/record-parts";
import { RecordTable } from "../shared/record-table";
import { clock, stamp } from "../shared/time";
import { Act, Header, Panel } from "../shared/ui";
import {
  BASE,
  type Health,
  outages,
  serviceById,
  servicePath,
  services,
  state,
  worstFirst,
} from "./data";
import { HistoryStrip, percent, State } from "./parts";

function Now() {
  const open = outages.filter((outage) => !outage.endedAt);
  if (state === "new")
    return (
      <Calm
        title="Waiting for the first checks"
        text="DSUI checks every service on a schedule. Results appear here within a minute."
        action={{ label: "Settings", path: `${BASE}/settings` }}
      />
    );
  if (!open.length)
    return (
      <Calm
        title="Every service is healthy"
        text={`${services.length} services answered their last check.`}
        action={{ label: "Settings", path: `${BASE}/settings` }}
      />
    );
  const failures: Failure[] = open.map((outage) => {
    const service = serviceById.get(outage.serviceId);
    return {
      id: outage.id,
      title: `${service?.name} is ${outage.severity === "warning" ? "degraded" : "down"}`,
      streak: 0,
      cause: service?.detail ?? outage.summary,
      detail: `Since ${stamp(outage.startedAt)} · ${service?.adapter}`,
      strip: service ? (
        <HistoryStrip service={service} count={12} hours={1} />
      ) : null,
      actions: null,
      log: (service?.checks ?? []).map(
        (check) =>
          `${check.ok ? "ok  " : "FAIL"}  ${check.label}${check.detail ? `: ${check.detail}` : ""}`,
      ),
    };
  });
  return (
    <FailingNow
      title="Ongoing outages"
      total={failures.length}
      failures={failures}
      all={{ label: "Settings", path: `${BASE}/settings` }}
    />
  );
}

function Figures() {
  const measured = services.filter((item) => item.availability7d !== null);
  const availability = measured.length
    ? measured.reduce((sum, item) => sum + (item.availability7d ?? 0), 0) /
      measured.length
    : null;
  const healthy = services.filter((item) => item.health === "healthy").length;
  const ended = outages.filter((outage) => outage.endedAt);
  return (
    <Gauges
      items={[
        {
          label: "Availability, 7 days",
          value: percent(availability),
          note: "Across every service",
          path: BASE,
        },
        {
          label: "Healthy now",
          value: state === "new" ? "-" : `${healthy} of ${services.length}`,
          note: "At the last check",
          path: BASE,
        },
        {
          label: "Outages, 7 days",
          value: String(outages.length),
          note: `${outages.length - ended.length} ongoing`,
          path: BASE,
        },
        {
          label: "In maintenance",
          value: String(services.filter((item) => item.maintenance).length),
          note: "No alerts are sent",
          path: BASE,
        },
      ]}
    />
  );
}

function Services() {
  const [health, setHealth] = useState<Health | "all">("all");
  const [search, setSearch] = useState("");
  const shown = worstFirst.filter(
    (item) =>
      (health === "all" || item.health === health) &&
      `${item.name} ${item.adapter}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const count = (value: Health) =>
    services.filter((item) => item.health === value).length;
  return (
    <>
      <Toolbar>
        <Segments
          label="Status"
          value={health}
          onChange={setHealth}
          options={[
            { value: "all", label: "All", count: services.length },
            {
              value: "unavailable",
              label: "Unavailable",
              count: count("unavailable"),
            },
            { value: "warning", label: "Warning", count: count("warning") },
            { value: "healthy", label: "Healthy", count: count("healthy") },
          ]}
        />
        <Search label="Search services" value={search} onChange={setSearch} />
      </Toolbar>
      <Panel flush>
        <RecordTable
          items={shown}
          keyOf={(item) => item.id}
          to={(item) => servicePath(item.id)}
          label={(item) => item.name}
          minWidth={860}
          fields={[
            {
              id: "service",
              header: "Service",
              width: "minmax(200px, 1fr)",
              cell: (item) => (
                <span className="rx-two">
                  <strong>{item.name}</strong>
                  <small>{item.adapter}</small>
                </span>
              ),
            },
            {
              id: "status",
              header: "Status",
              width: "150px",
              cell: (item) => (
                <State health={item.health} maintenance={item.maintenance} />
              ),
            },
            {
              id: "history",
              header: "Last 24 hours",
              width: "270px",
              cell: (item) => (
                <HistoryStrip service={item} count={24} hours={1} />
              ),
            },
            {
              id: "availability",
              header: "7 days",
              width: "90px",
              cell: (item) => percent(item.availability7d),
            },
            {
              id: "latency",
              header: "Response",
              width: "90px",
              cell: (item) =>
                item.latencyMs === undefined ? "-" : `${item.latencyMs} ms`,
            },
            {
              id: "score",
              header: "Score",
              width: "70px",
              cell: (item) => item.score ?? "-",
            },
          ]}
        />
      </Panel>
    </>
  );
}

export function Home() {
  const checked = clock(new Date(), true);
  return (
    <>
      <Header
        art={<Art name="checks" size={52} />}
        title="Service health"
        subtitle={state === "new" ? undefined : `Checked ${checked}`}
        actions={
          <Act
            icon="retry"
            label="Check now"
            title="Check now?"
            description="Runs every check of every service once, outside its schedule."
          />
        }
      />
      <Now />
      <Figures />
      <Services />
    </>
  );
}
