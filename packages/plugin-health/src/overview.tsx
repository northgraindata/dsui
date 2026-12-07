/* Service health: what is down, and how every service has been. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { art } from "./art";
import { type FleetItem, fleetSchema, reportSchema } from "./contract";
import { ui } from "./host-ui";
import { pageStyles } from "./page-styles";
import {
  clock,
  type Health,
  HistoryStrip,
  percent,
  State,
  stamp,
  useAction,
  useResource,
} from "./parts";
import { React } from "./react";

const order: Record<Health, number> = {
  unavailable: 0,
  warning: 1,
  unknown: 2,
  healthy: 3,
};

const pathOf = (id: string) => `/services/${encodeURIComponent(id)}`;

export function Overview({ client }: ComponentProps) {
  const fleet = useResource(client, "service-health", {}, fleetSchema);
  const report = useResource(client, "report", { days: 7 }, reportSchema);
  const check = useAction(client, fleet.reload);
  const [asking, setAsking] = React.useState(false);
  const { Button, ConfirmDialog, PageHeading } = ui;
  const data = fleet.data;
  const checked = Math.max(
    0,
    ...(data?.items.map((item) => item.lastCheckedAt ?? 0) ?? []),
  );
  return (
    <div className="hl-page">
      <style>{pageStyles}</style>
      <PageHeading
        art={art}
        title="Service health"
        {...(checked ? { subtitle: `Checked ${clock(checked, true)}` } : {})}
        actions={
          <Button variant="secondary" onClick={() => setAsking(true)}>
            Check now
          </Button>
        }
      />
      {(fleet.error || check.error) && (
        <p className="hl-error" role="alert">
          {fleet.error ?? check.error}
        </p>
      )}
      {!data && !fleet.error && <p role="status">Loading service health…</p>}
      {data && (
        <>
          <Now client={client} items={data.items} />
          <Figures
            items={data.items}
            availability={data.availability7d}
            outages={
              report.data ? report.data.current.outagesStarted : undefined
            }
            ongoing={data.activeOutages}
          />
          <Services client={client} items={data.items} />
        </>
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Check now?"
        description="Runs every check of every service once, outside its schedule."
        confirmLabel="Check now"
        onConfirm={() => check.run("check-now", {})}
      />
    </div>
  );
}

function Now({
  client,
  items,
}: {
  client: ComponentProps["client"];
  items: FleetItem[];
}) {
  const { Calm, Failures } = ui;
  const settings = {
    label: "Settings",
    onClick: () => client.navigate("/settings"),
  };
  if (!items.length)
    return (
      <Calm
        title="No services yet"
        text="Connect a service to see its health here."
      />
    );
  if (items.every((item) => item.health === "unknown"))
    return (
      <Calm
        title="Waiting for the first checks"
        text="DSUI checks every service on a schedule. Results appear here within a minute."
        action={settings}
      />
    );
  const open = items
    .filter((item) => item.outageId)
    .sort((a, b) => order[a.health] - order[b.health]);
  if (!open.length)
    return (
      <Calm
        title="Every service is healthy"
        text={`${items.length} ${items.length === 1 ? "service" : "services"} answered their last check.`}
        action={settings}
      />
    );
  return (
    <Failures
      title="Ongoing outages"
      items={open.map((item) => ({
        id: item.id,
        title: `${item.name} is ${item.health === "warning" ? "degraded" : "down"}`,
        cause: item.detail ?? "A check is failing",
        detail: [item.since ? `Since ${stamp(item.since)}` : "", item.adapter]
          .filter(Boolean)
          .join(" · "),
        strip: (
          <HistoryStrip name={item.name} buckets={item.strip.slice(-12)} />
        ),
        actions: (
          <ui.Button
            size="small"
            variant="ghost"
            aria-label={`Open ${item.name}`}
            onClick={() => client.navigate(pathOf(item.id))}
          >
            Open
          </ui.Button>
        ),
        log: (item.checks ?? []).map(
          (entry) =>
            `${entry.ok ? "ok  " : "FAIL"}  ${entry.label}${entry.detail ? `: ${entry.detail}` : ""}`,
        ),
      }))}
    />
  );
}

function Figures({
  items,
  availability,
  outages,
  ongoing,
}: {
  items: FleetItem[];
  availability: number | null;
  outages: number | undefined;
  ongoing: number;
}) {
  const { Stats } = ui;
  const healthy = items.filter((item) => item.health === "healthy").length;
  const measured = items.some((item) => item.health !== "unknown");
  return (
    <Stats
      items={[
        {
          label: "Availability, 7 days",
          value: percent(availability),
          note: "Across every service",
        },
        {
          label: "Healthy now",
          value: measured ? `${healthy} of ${items.length}` : "-",
          note: "At the last check",
        },
        {
          label: "Outages, 7 days",
          value: outages ?? "-",
          note: `${ongoing} ongoing`,
        },
        {
          label: "In maintenance",
          value: items.filter((item) => item.maintenance).length,
          note: "No alerts are sent",
        },
      ]}
    />
  );
}

function Services({
  client,
  items,
}: {
  client: ComponentProps["client"];
  items: FleetItem[];
}) {
  const [health, setHealth] = React.useState<Health | "all">("all");
  const [search, setSearch] = React.useState("");
  const { Panel, RecordRows, SearchField, Segments, Toolbar } = ui;
  const term = search.trim().toLowerCase();
  const shown = items
    .filter(
      (item) =>
        (health === "all" || item.health === health) &&
        `${item.name} ${item.adapter}`.toLowerCase().includes(term),
    )
    .sort(
      (a, b) =>
        order[a.health] - order[b.health] || a.name.localeCompare(b.name),
    );
  const count = (value: Health) =>
    items.filter((item) => item.health === value).length;
  return (
    <>
      <Toolbar>
        <Segments<Health | "all">
          label="Status"
          value={health}
          onChange={setHealth}
          options={[
            { value: "all", label: "All", count: items.length },
            {
              value: "unavailable",
              label: "Unavailable",
              count: count("unavailable"),
            },
            { value: "warning", label: "Warning", count: count("warning") },
            { value: "healthy", label: "Healthy", count: count("healthy") },
          ]}
        />
        <SearchField
          label="Search services"
          value={search}
          onChange={setSearch}
        />
      </Toolbar>
      <Panel flush>
        {shown.length ? (
          <RecordRows<FleetItem>
            items={shown}
            keyOf={(item) => item.id}
            onOpen={(item) => client.navigate(pathOf(item.id))}
            labelOf={(item) => item.name}
            minWidth={860}
            columns={[
              {
                id: "service",
                header: "Service",
                width: "minmax(180px, 1fr)",
                cell: (item) => (
                  <span className="dsui-record-two">
                    <span>{item.name}</span>
                    <small>{item.adapter}</small>
                  </span>
                ),
              },
              {
                id: "status",
                header: "Status",
                width: "130px",
                cell: (item) => (
                  <State health={item.health} maintenance={item.maintenance} />
                ),
              },
              {
                id: "history",
                header: "Last 24 hours",
                width: "230px",
                cell: (item) => (
                  <HistoryStrip
                    name={item.name}
                    buckets={item.strip.slice(-24)}
                    fill
                  />
                ),
              },
              {
                id: "availability",
                header: "7 days",
                width: "80px",
                cell: (item) => <span>{percent(item.availability7d)}</span>,
              },
              {
                id: "latency",
                header: "Response",
                width: "80px",
                cell: (item) => (
                  <span>
                    {item.latencyMs === undefined
                      ? "-"
                      : `${Math.round(item.latencyMs)} ms`}
                  </span>
                ),
              },
              {
                id: "score",
                header: "Score",
                width: "60px",
                cell: (item) => (
                  <span>
                    {item.score === undefined ? "-" : Math.round(item.score)}
                  </span>
                ),
              },
            ]}
          />
        ) : (
          <p className="hl-empty">
            {items.length
              ? "No services match these filters."
              : "No services configured yet."}
          </p>
        )}
      </Panel>
    </>
  );
}
