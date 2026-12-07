/* One service: its checks, how fast it answers and what went wrong before. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { z } from "@northgraindata/dsui-plugin-sdk";
import { art } from "./art";
import {
  type Check,
  type ServiceDetail,
  serviceDetailSchema,
} from "./contract";
import { ui } from "./host-ui";
import { pageStyles } from "./page-styles";
import {
  clock,
  duration,
  HistoryStrip,
  percent,
  State,
  stamp,
  useAction,
  useResource,
} from "./parts";
import { React } from "./react";

const nodeSchema = z.object({
  props: z.object({ props: z.object({ serviceId: z.string() }) }),
});

/** One hour is the finest history kept, so no window is shorter than a day. */
const spans = { "24h": 86_400_000, "7d": 604_800_000 } as const;
/** A maintenance window started here ends by itself after this long. */
const MAINTENANCE_MS = 3_600_000;

export function Service({ client, node }: ComponentProps) {
  const serviceId = nodeSchema.parse(node).props.props.serviceId;
  const detail = useResource(
    client,
    "service-detail",
    { serviceId },
    serviceDetailSchema,
  );
  const act = useAction(client, detail.reload);
  const [asking, setAsking] = React.useState<"check" | "start" | "end">();
  const [target, setTarget] = React.useState<string>();
  const { Button, ConfirmDialog, PageHeading, Stats, Panel, Input, Modal } = ui;
  const data = detail.data;
  const back = {
    label: "Service health",
    onOpen: () => client.navigate("/health"),
  };
  if (!data)
    return (
      <div className="hl-page">
        <style>{pageStyles}</style>
        <PageHeading art={art} title="Service" crumbs={[back]} />
        {detail.error ? (
          <p className="hl-error" role="alert">
            {detail.error}
          </p>
        ) : (
          <p role="status">Loading…</p>
        )}
      </div>
    );
  const state = data.state;
  const week = data.ranges.find((range) => range.days === 7);
  const maintenance = data.suppressions.find(
    (item) =>
      item.kind === "maintenance" &&
      item.startsAt <= Date.now() &&
      item.endsAt > Date.now(),
  );
  return (
    <div className="hl-page">
      <style>{pageStyles}</style>
      <PageHeading
        art={art}
        title={data.service.name}
        crumbs={[back]}
        subtitle={
          <>
            <State
              health={state?.health ?? "unknown"}
              maintenance={state?.maintenance ?? false}
            />
            {" · "}
            {state ? `Since ${stamp(state.since)} · ` : ""}
            {data.service.adapter}
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsking("check")}>
              Check now
            </Button>
            <Button
              variant="secondary"
              onClick={() => setAsking(maintenance ? "end" : "start")}
            >
              {maintenance ? "End maintenance" : "Maintenance"}
            </Button>
          </>
        }
      />
      {(detail.error || act.error) && (
        <p className="hl-error" role="alert">
          {detail.error ?? act.error}
        </p>
      )}
      <Stats
        items={[
          {
            label: "Response",
            value:
              state?.latencyMs === undefined
                ? "-"
                : `${Math.round(state.latencyMs)} ms`,
            note: "Last check",
          },
          {
            label: "Availability, 7 days",
            value: percent(week?.availability ?? null),
            note: "Measured checks",
          },
          {
            label: "Score",
            value: state?.score === undefined ? "-" : Math.round(state.score),
            note: "Reported by the adapter",
          },
        ]}
      />
      <Panel title="Last 90 days">
        <HistoryStrip name={data.service.name} buckets={data.daily} fill />
      </Panel>
      <Checks checks={state?.checks ?? []} />
      <Response latency={data.latency} />
      <Objective
        data={data}
        change={() => setTarget(String(data.slo?.budget.targetPercent ?? 99.9))}
      />
      <Outages data={data} />
      <ConfirmDialog
        open={asking === "check"}
        onOpenChange={(open) => (open ? undefined : setAsking(undefined))}
        title="Check now?"
        description="Runs every check of this service once."
        confirmLabel="Check now"
        onConfirm={() => act.run("check-now", { serviceIds: [serviceId] })}
      />
      <ConfirmDialog
        open={asking === "start"}
        onOpenChange={(open) => (open ? undefined : setAsking(undefined))}
        title="Start a maintenance window?"
        description="No alerts are sent for one hour. The checks keep running."
        confirmLabel="Start maintenance"
        onConfirm={() =>
          act.run("create-suppression", {
            kind: "maintenance",
            serviceId,
            startsAt: Date.now(),
            endsAt: Date.now() + MAINTENANCE_MS,
          })
        }
      />
      <ConfirmDialog
        open={asking === "end"}
        onOpenChange={(open) => (open ? undefined : setAsking(undefined))}
        title="End the maintenance window?"
        description="Alerts are sent again from now on."
        confirmLabel="End maintenance"
        onConfirm={() =>
          act.run("delete-suppression", { id: maintenance?.id ?? "" })
        }
      />
      {target !== undefined && (
        <Modal
          open
          onOpenChange={(open) => (open ? undefined : setTarget(undefined))}
          title="Change the target"
          description="The error budget is counted again from the recorded checks."
        >
          <form
            className="hl-form"
            onSubmit={(event) => {
              event.preventDefault();
              void act
                .run("set-slo", {
                  serviceId,
                  targetPercent: Number(target),
                  windowDays: data.slo?.budget.windowDays ?? 7,
                })
                .then(() => setTarget(undefined));
            }}
          >
            <div>
              <span>Availability target, %</span>
              <Input
                aria-label="Availability target, %"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                value={target}
                onChange={(event) => setTarget(event.target.value)}
              />
            </div>
            <footer>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setTarget(undefined)}
              >
                Cancel
              </Button>
              <Button type="submit">Save target</Button>
            </footer>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Checks({ checks }: { checks: Check[] }) {
  const { Panel, RecordRows } = ui;
  return (
    <Panel title="Checks" flush>
      {checks.length ? (
        <RecordRows<Check>
          items={checks}
          keyOf={(check) => check.id}
          minWidth={560}
          columns={[
            {
              id: "check",
              header: "Check",
              width: "minmax(180px, 1fr)",
              cell: (check) => <span>{check.label}</span>,
            },
            {
              id: "result",
              header: "Result",
              width: "110px",
              cell: (check) => (
                <span
                  className="hl-state"
                  data-tone={check.ok ? "healthy" : "unavailable"}
                >
                  {check.ok ? "Passing" : "Failing"}
                </span>
              ),
            },
            {
              id: "detail",
              header: "Detail",
              width: "minmax(220px, 1.6fr)",
              cell: (check) => <span>{check.detail ?? "-"}</span>,
            },
          ]}
        />
      ) : (
        <p className="hl-empty">No check has run yet.</p>
      )}
    </Panel>
  );
}

function Response({ latency }: { latency: ServiceDetail["latency"] }) {
  const [window, setWindow] = React.useState<keyof typeof spans>("24h");
  const { LineChart, Panel, Segments } = ui;
  const read = (time: number) => {
    const bucket = [...latency].reverse().find((entry) => entry.time <= time);
    return bucket && time - bucket.time < 3_600_000 && bucket.average !== null
      ? bucket.average
      : Number.NaN;
  };
  return (
    <Panel
      title="Response time"
      aside={
        <Segments<keyof typeof spans>
          label="Time window"
          value={window}
          onChange={setWindow}
          options={[
            { value: "24h", label: "24h" },
            { value: "7d", label: "7d" },
          ]}
        />
      }
    >
      <LineChart
        label="Response time"
        span={spans[window]}
        read={read}
        show={(value) => `${Math.round(value)} ms`}
        stamp={(time) => (window === "7d" ? stamp(time) : clock(time))}
      />
    </Panel>
  );
}

function Objective({
  data,
  change,
}: {
  data: ServiceDetail;
  change: () => void;
}) {
  const { Button, Panel, RecordRows } = ui;
  const budget = data.slo?.budget;
  const used =
    budget?.consumedPercent == null
      ? null
      : Math.min(1, budget.consumedPercent / 100);
  const ms = (value: number | null) =>
    value === null ? "-" : `${Math.round(value)} ms`;
  return (
    <Panel
      title="Availability objective"
      flush
      aside={
        // A target set in dsui.yaml is changed there.
        data.slo?.source === "configuration" ? (
          <small>Set in dsui.yaml</small>
        ) : (
          <Button size="small" variant="ghost" onClick={change}>
            {budget ? "Change target" : "Set a target"}
          </Button>
        )
      }
    >
      {budget && (
        <div className="hl-objective">
          <strong>{percent(budget.availability)}</strong>
          <span>
            against a target of {budget.targetPercent}% over {budget.windowDays}{" "}
            days
          </span>
          {used !== null && (
            <>
              <span
                className="hl-budget"
                role="img"
                aria-label={`${Math.round(used * 100)}% of the error budget used`}
              >
                <i
                  data-tone={
                    used >= 1
                      ? "unavailable"
                      : used > 0.75
                        ? "warning"
                        : "healthy"
                  }
                  style={{ width: `${used * 100}%` }}
                />
              </span>
              <small>
                {used >= 1
                  ? "The error budget is spent"
                  : `${Math.round((1 - used) * 100)}% of the error budget left`}
              </small>
            </>
          )}
        </div>
      )}
      <RecordRows<ServiceDetail["ranges"][number]>
        items={data.ranges}
        keyOf={(range) => String(range.days)}
        minWidth={480}
        columns={[
          {
            id: "window",
            header: "Window",
            width: "minmax(90px, 1fr)",
            cell: (range) => (
              <span>
                {range.days === 1 ? "24 hours" : `${range.days} days`}
              </span>
            ),
          },
          {
            id: "availability",
            header: "Availability",
            width: "110px",
            cell: (range) => <span>{percent(range.availability)}</span>,
          },
          {
            id: "p50",
            header: "p50",
            width: "80px",
            cell: (range) => <span>{ms(range.p50)}</span>,
          },
          {
            id: "p95",
            header: "p95",
            width: "80px",
            cell: (range) => <span>{ms(range.p95)}</span>,
          },
          {
            id: "p99",
            header: "p99",
            width: "80px",
            cell: (range) => <span>{ms(range.p99)}</span>,
          },
        ]}
      />
    </Panel>
  );
}

function Outages({ data }: { data: ServiceDetail }) {
  const { Panel, RecordRows } = ui;
  return (
    <Panel title="Outages" flush>
      {data.outages.length ? (
        <RecordRows<ServiceDetail["outages"][number]>
          items={data.outages}
          keyOf={(outage) => outage.id}
          minWidth={620}
          columns={[
            {
              id: "started",
              header: "Started",
              width: "130px",
              cell: (outage) => <span>{stamp(outage.startedAt)}</span>,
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
              cell: (outage) => <span>{outage.summary}</span>,
            },
            {
              id: "lasted",
              header: "Lasted",
              width: "110px",
              cell: (outage) => (
                <span>
                  {outage.endedAt
                    ? duration(outage.endedAt - outage.startedAt)
                    : "Ongoing"}
                </span>
              ),
            },
          ]}
        />
      ) : (
        <p className="hl-empty">No outage in the last 90 days.</p>
      )}
    </Panel>
  );
}
