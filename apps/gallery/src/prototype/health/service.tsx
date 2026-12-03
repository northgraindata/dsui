/* One service: its checks, how fast it answers and what went wrong before. */
import { useState } from "react";
import { Art } from "../shared/art";
import { LineChart } from "../shared/line-chart";
import { Segments } from "../shared/list";
import { Gauges } from "../shared/record-parts";
import { RecordTable } from "../shared/record-table";
import { Bar } from "../shared/records";
import { clock, stamp } from "../shared/time";
import { Act, Header, Panel } from "../shared/ui";
import { BASE, outages, ranges, type Service, SLO_TARGET } from "./data";
import { HistoryStrip, percent, State } from "./parts";

const minutes = (from: Date, to: Date | null) => {
  const total = Math.round(
    ((to ?? new Date(2026, 10, 27, 14, 0)).getTime() - from.getTime()) / 60_000,
  );
  return total < 60
    ? `${total} min`
    : `${Math.floor(total / 60)}h ${total % 60}m`;
};

function Checks({ service }: { service: Service }) {
  return (
    <Panel title="Checks" flush>
      <RecordTable
        items={service.checks}
        keyOf={(check) => check.id}
        fields={[
          {
            id: "check",
            header: "Check",
            width: "minmax(180px, 1fr)",
            cell: (check) => <strong>{check.label}</strong>,
          },
          {
            id: "result",
            header: "Result",
            width: "110px",
            cell: (check) => (
              <span
                className="hl-state"
                data-state={check.ok ? "success" : "failed"}
              >
                {check.ok ? "Passing" : "Failing"}
              </span>
            ),
          },
          {
            id: "detail",
            header: "Detail",
            width: "minmax(220px, 1.6fr)",
            cell: (check) => check.detail ?? "-",
          },
        ]}
      />
    </Panel>
  );
}

const spans = { "1h": 3600, "24h": 86_400, "7d": 604_800 } as const;

function Response({ service }: { service: Service }) {
  const [window, setWindow] = useState<keyof typeof spans>("24h");
  const base = service.latencyMs ?? 80;
  return (
    <Panel
      title="Response time"
      aside={
        <Segments
          label="Time window"
          value={window}
          onChange={setWindow}
          options={[
            { value: "1h", label: "1h" },
            { value: "24h", label: "24h" },
            { value: "7d", label: "7d" },
          ]}
        />
      }
    >
      <LineChart
        label="Response time"
        span={spans[window] * 1000}
        read={(time) => {
          const part = time / (spans[window] * 8);
          return (
            base * (1.05 + Math.sin(part) * 0.18 + Math.sin(part * 3.7) * 0.09)
          );
        }}
        show={(value) => `${Math.round(value)} ms`}
        stamp={(time) =>
          window === "7d" ? stamp(new Date(time)) : clock(new Date(time))
        }
      />
    </Panel>
  );
}

function Objective({ service }: { service: Service }) {
  const seven = service.availability7d ?? 100;
  const budget = 100 - SLO_TARGET;
  const used = Math.min(1, (100 - seven) / budget);
  return (
    <Panel
      title="Availability objective"
      flush
      aside={
        <Act
          icon="edit"
          label="Change target"
          title="Change the target?"
          description="The error budget is counted again from the recorded checks."
        />
      }
    >
      <div className="hl-objective">
        <strong>{percent(seven)}</strong>
        <span>against a target of {SLO_TARGET}% over 7 days</span>
        <Bar
          share={used}
          tone={used >= 1 ? "bad" : used > 0.75 ? "warn" : "good"}
          label={`${Math.round(used * 100)}% of the error budget used`}
        />
        <small>
          {used >= 1
            ? "The error budget is spent"
            : `${Math.round((1 - used) * 100)}% of the error budget left`}
        </small>
      </div>
      <RecordTable
        items={ranges(service)}
        keyOf={(range) => String(range.days)}
        fields={[
          {
            id: "window",
            header: "Window",
            width: "minmax(90px, 1fr)",
            cell: (range) =>
              range.days === 1 ? "24 hours" : `${range.days} days`,
          },
          {
            id: "availability",
            header: "Availability",
            width: "110px",
            cell: (range) => percent(range.availability),
          },
          {
            id: "p50",
            header: "p50",
            width: "80px",
            cell: (range) => `${Math.round(range.p50)} ms`,
          },
          {
            id: "p95",
            header: "p95",
            width: "80px",
            cell: (range) => `${Math.round(range.p95)} ms`,
          },
          {
            id: "p99",
            header: "p99",
            width: "80px",
            cell: (range) => `${Math.round(range.p99)} ms`,
          },
        ]}
      />
    </Panel>
  );
}

function Outages({ service }: { service: Service }) {
  const own = outages.filter((outage) => outage.serviceId === service.id);
  return (
    <Panel title="Outages" flush>
      {own.length ? (
        <RecordTable
          items={own}
          keyOf={(outage) => outage.id}
          minWidth={620}
          fields={[
            {
              id: "started",
              header: "Started",
              width: "130px",
              cell: (outage) => stamp(outage.startedAt),
            },
            {
              id: "severity",
              header: "Severity",
              width: "130px",
              cell: (outage) => <State health={outage.severity} />,
            },
            {
              id: "summary",
              header: "What happened",
              width: "minmax(220px, 1fr)",
              cell: (outage) => outage.summary,
            },
            {
              id: "lasted",
              header: "Lasted",
              width: "110px",
              cell: (outage) =>
                outage.endedAt
                  ? minutes(outage.startedAt, outage.endedAt)
                  : "Ongoing",
            },
          ]}
        />
      ) : (
        <p className="hl-empty">No outage in the last 90 days.</p>
      )}
    </Panel>
  );
}

export function ServicePage({ service }: { service: Service }) {
  return (
    <>
      <Header
        art={<Art name="checks" size={52} />}
        title={service.name}
        crumbs={[["Service health", BASE]]}
        meta={
          <State health={service.health} maintenance={service.maintenance} />
        }
        subtitle={
          service.since
            ? `Since ${stamp(service.since)} · ${service.adapter}`
            : service.adapter
        }
        actions={
          <>
            <Act
              icon="retry"
              label="Check now"
              title="Check now?"
              description="Runs every check of this service once."
            />
            <Act
              icon="pause"
              label="Maintenance"
              title="Start a maintenance window?"
              description="No alerts are sent while it is open. The checks keep running."
            />
          </>
        }
      />
      <Gauges
        items={[
          {
            label: "Response",
            value:
              service.latencyMs === undefined ? "-" : `${service.latencyMs} ms`,
            note: "Last check",
            path: BASE,
          },
          {
            label: "Availability, 7 days",
            value: percent(service.availability7d),
            note: "Measured checks",
            path: BASE,
          },
          {
            label: "Score",
            value: String(service.score ?? "-"),
            note: "Reported by the adapter",
            path: BASE,
          },
        ]}
      />
      <Panel title="Last 90 days">
        <div className="hl-days">
          <HistoryStrip service={service} count={90} hours={24} />
        </div>
      </Panel>
      <Checks service={service} />
      <Response service={service} />
      <Objective service={service} />
      <Outages service={service} />
    </>
  );
}
