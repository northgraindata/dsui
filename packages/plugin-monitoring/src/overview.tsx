/* Host resources: what is running out, how it got there and who is using it. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import type { z } from "@northgraindata/dsui-plugin-sdk";
import type { FailuresProps } from "@northgraindata/dsui-ui/kit";
import { art } from "./art";
import { type Snapshot, seriesSchema, snapshotSchema } from "./contract";
import { formatBytes } from "./format";
import { ui } from "./host-ui";
import { React } from "./react";
import { pageStyles } from "./styles";

type Client = ComponentProps["client"];
type Metric = "cpu" | "memory" | "disk";

/* The thresholds disks are colored by. */
const WARN = 0.8;
const BAD = 0.9;

const percent = (share: number) => `${Math.round(share * 100)}%`;
const spans = {
  "5m": 300_000,
  "1h": 3_600_000,
  "24h": 86_400_000,
  "7d": 604_800_000,
} as const;
type Window = keyof typeof spans;

function useResource<S extends z.ZodTypeAny>(
  client: Client,
  resourceId: string,
  input: Record<string, unknown>,
  schema: S,
) {
  const key = JSON.stringify(input);
  const [result, setResult] = React.useState<{
    key: string;
    value: z.output<S>;
  }>();
  const [error, setError] = React.useState<string>();
  const wanted = `${resourceId}:${key}`;
  React.useEffect(() => {
    let active = true;
    const update = (value: unknown) => {
      if (!active) return;
      const parsed = schema.safeParse(value);
      if (parsed.success) {
        setResult({ key: wanted, value: parsed.data });
        setError(undefined);
      } else setError("The server returned an invalid response");
    };
    const reference = { resourceId, input: JSON.parse(key) };
    void client
      .executeResource(reference)
      .then(update)
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load");
      });
    const unsubscribe = client.watchResource?.(reference, update);
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [client, resourceId, key, wanted, schema]);
  return { data: result?.key === wanted ? result.value : undefined, error };
}

export function Overview({ client }: ComponentProps) {
  const snapshot = useResource(client, "host-snapshot", {}, snapshotSchema);
  const data = snapshot.data;
  const { PageHeading } = ui;
  return (
    <div className="mon-page">
      <style>{pageStyles}</style>
      <PageHeading art={art} title="Host resources" />
      {snapshot.error && (
        <p className="mon-error" role="alert">
          {snapshot.error}
        </p>
      )}
      {!data && !snapshot.error && <p role="status">Reading the host…</p>}
      {data && (
        <>
          <Now client={client} data={data} />
          <Figures data={data} />
          <History client={client} cores={data.cores} />
          <Volumes volumes={data.volumes} />
          <Processes processes={data.processes} />
          <Activity activity={data.activity} />
        </>
      )}
    </div>
  );
}

/** Only what is past its threshold; an empty list is a calm host. */
function Now({ client, data }: { client: Client; data: Snapshot }) {
  const { Calm, Failures } = ui;
  const busiest = (pick: "cpu" | "memory") =>
    [...data.processes]
      .sort((a, b) => (b[pick] ?? 0) - (a[pick] ?? 0))
      .slice(0, 3)
      .map(
        (item) =>
          `${item.service} (${item.adapter}, PID ${item.pid}): ${pick === "cpu" ? `${(item.cpu ?? 0).toFixed(1)}% CPU` : formatBytes(item.memory ?? 0)}`,
      );
  const problems: FailuresProps["items"][number][] = [];
  for (const volume of data.volumes) {
    const share = volume.used / volume.total;
    if (share < WARN) continue;
    problems.push({
      id: volume.path,
      title: `${volume.mount} volume is ${percent(share)} full`,
      cause: `${formatBytes(volume.total - volume.used)} left of ${formatBytes(volume.total)}`,
      detail: volume.path,
      log: [`${formatBytes(volume.used)} used at ${volume.path}`],
    });
  }
  const memory = data.memoryUsed / data.memoryTotal;
  if (memory >= WARN)
    problems.push({
      id: "memory",
      title: `Memory is ${percent(memory)} used`,
      cause: `${formatBytes(data.memoryTotal - data.memoryUsed)} available of ${formatBytes(data.memoryTotal)}`,
      detail: data.processes[0]
        ? `Largest adapter: ${data.processes[0].service}`
        : "",
      log: busiest("memory"),
    });
  if ((data.load[0] ?? 0) > data.cores)
    problems.push({
      id: "load",
      title: `More work waiting than the ${data.cores} cores can run`,
      cause: `Load ${data.load.map((value) => value.toFixed(1)).join(" / ")} over 1, 5 and 15 minutes`,
      detail: "",
      log: busiest("cpu"),
    });
  return problems.length ? (
    <Failures title="Needs attention" items={problems} />
  ) : (
    <Calm
      title="The host has room"
      text={`Memory, disks and load are all under their limits. Up ${data.hostUptime}.`}
      action={{
        label: "Settings",
        onClick: () => client.navigate("/settings"),
      }}
    />
  );
}

function Figures({ data }: { data: Snapshot }) {
  const { Stats } = ui;
  const busiest = [...data.volumes].sort(
    (a, b) => b.used / b.total - a.used / a.total,
  )[0];
  const memory = data.memoryUsed / data.memoryTotal;
  const load = data.load[0] ?? 0;
  return (
    <Stats
      items={[
        {
          label: "CPU load",
          value: load.toFixed(2),
          note: `${data.cores} cores, 1 minute average`,
          share: load / data.cores,
        },
        {
          label: "Memory",
          value: percent(memory),
          note: `${formatBytes(data.memoryUsed)} of ${formatBytes(data.memoryTotal)}`,
          share: memory,
        },
        busiest
          ? {
              label: `Disk ${busiest.mount}`,
              value: percent(busiest.used / busiest.total),
              note: `${formatBytes(busiest.total - busiest.used)} free`,
              share: busiest.used / busiest.total,
            }
          : {
              label: "Disk",
              value: "-",
              note: "No configured path could be read",
            },
        {
          label: "DSUI",
          value: formatBytes(data.processMemory),
          note: `Running ${data.processUptime}`,
        },
      ]}
    />
  );
}

function History({ client, cores }: { client: Client; cores: number }) {
  const [metric, setMetric] = React.useState<Metric>("cpu");
  const [window, setWindow] = React.useState<Window>("5m");
  const { LineChart, Panel, Segments } = ui;
  const series = useResource(
    client,
    `host-${metric}-series`,
    { window },
    seriesSchema,
  );
  const points = series.data?.points ?? [];
  // A reading stands until the next one; a longer silence is a gap.
  const bucket = Math.max(10_000, Math.round(spans[window] / 400));
  const read = (time: number) => {
    for (let index = points.length - 1; index >= 0; index -= 1) {
      const point = points[index];
      if (point && point.time <= time)
        return time - point.time <= bucket * 3 ? point.value : Number.NaN;
    }
    return Number.NaN;
  };
  const limits: Record<Metric, { value: number; label: string }> = {
    cpu: { value: cores, label: `${cores} cores` },
    memory: { value: WARN * 100, label: "80%" },
    disk: { value: BAD * 100, label: "90%" },
  };
  return (
    <Panel
      title="History"
      aside={
        <span className="mon-controls">
          <Segments<Metric>
            label="Value"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "cpu", label: "CPU load" },
              { value: "memory", label: "Memory" },
              { value: "disk", label: "Disk" },
            ]}
          />
          <Segments<Window>
            label="Time window"
            value={window}
            onChange={setWindow}
            options={(Object.keys(spans) as Window[]).map((value) => ({
              value,
              label: value,
            }))}
          />
        </span>
      }
    >
      {series.error ? (
        <p className="mon-error" role="alert">
          {series.error}
        </p>
      ) : (
        <LineChart
          label={
            metric === "cpu"
              ? "CPU load"
              : metric === "memory"
                ? "Memory used"
                : "Disk used"
          }
          read={read}
          span={spans[window]}
          show={(value) =>
            metric === "cpu" ? value.toFixed(1) : `${Math.round(value)}%`
          }
          stamp={(time) =>
            window === "7d"
              ? new Date(time).toLocaleDateString("en", {
                  weekday: "short",
                  day: "numeric",
                })
              : new Date(time).toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                  ...(window === "5m" ? { second: "2-digit" } : {}),
                })
          }
          limit={limits[metric]}
          {...(metric === "cpu" ? {} : { max: 100 })}
        />
      )}
    </Panel>
  );
}

function Volumes({ volumes }: { volumes: Snapshot["volumes"] }) {
  const { Panel, RecordRows } = ui;
  return (
    <Panel title="Volumes" flush>
      {volumes.length ? (
        <RecordRows<Snapshot["volumes"][number]>
          items={volumes}
          keyOf={(volume) => volume.path}
          minWidth={560}
          columns={[
            {
              id: "volume",
              header: "Volume",
              width: "minmax(180px, 1fr)",
              cell: (volume) => (
                <span className="dsui-record-two">
                  <span>{volume.mount}</span>
                  <small>{volume.path}</small>
                </span>
              ),
            },
            {
              id: "used",
              header: "Used",
              width: "minmax(160px, 1.4fr)",
              cell: (volume) => {
                const share = volume.used / volume.total;
                return (
                  <span className="mon-use">
                    <span className="mon-bar" aria-hidden="true">
                      <i
                        data-tone={
                          share >= BAD
                            ? "unavailable"
                            : share >= WARN
                              ? "warning"
                              : "running"
                        }
                        style={{ width: percent(share) }}
                      />
                    </span>
                    {percent(share)}
                  </span>
                );
              },
            },
            {
              id: "free",
              header: "Free",
              width: "110px",
              cell: (volume) => (
                <span>{formatBytes(volume.total - volume.used)}</span>
              ),
            },
            {
              id: "total",
              header: "Size",
              width: "100px",
              cell: (volume) => <span>{formatBytes(volume.total)}</span>,
            },
          ]}
        />
      ) : (
        <p className="mon-empty">
          No configured paths could be read. Check the monitoring paths and
          filesystem permissions.
        </p>
      )}
    </Panel>
  );
}

function Processes({ processes }: { processes: Snapshot["processes"] }) {
  const { Panel, RecordRows } = ui;
  if (!processes.length) return null;
  return (
    <Panel title="Adapter processes" flush>
      <RecordRows<Snapshot["processes"][number]>
        items={processes}
        keyOf={(item) => String(item.pid)}
        minWidth={520}
        columns={[
          {
            id: "service",
            header: "Service",
            width: "minmax(200px, 1fr)",
            cell: (item) => (
              <span className="dsui-record-two">
                <span>{item.service}</span>
                <small>{item.adapter}</small>
              </span>
            ),
          },
          {
            id: "pid",
            header: "PID",
            width: "90px",
            cell: (item) => <code>{item.pid}</code>,
          },
          {
            id: "cpu",
            header: "CPU",
            width: "90px",
            cell: (item) => (
              <span>{item.cpu === null ? "-" : `${item.cpu.toFixed(1)}%`}</span>
            ),
          },
          {
            id: "memory",
            header: "Memory",
            width: "100px",
            cell: (item) => (
              <span>
                {item.memory === null ? "-" : formatBytes(item.memory)}
              </span>
            ),
          },
        ]}
      />
    </Panel>
  );
}

const outcomes = {
  success: { label: "Succeeded", tone: "healthy" },
  error: { label: "Failed", tone: "unavailable" },
  active: { label: "Running", tone: "running" },
  interrupted: { label: "Interrupted", tone: "muted" },
} as const;

const millis = (value: number) =>
  value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(1)} s`;

function Activity({ activity }: { activity: Snapshot["activity"] }) {
  const { Panel, RecordRows } = ui;
  if (!activity.length) return null;
  return (
    <Panel title="Recent activity" flush>
      <RecordRows<Snapshot["activity"][number]>
        items={activity}
        keyOf={(entry) => entry.id}
        minWidth={700}
        columns={[
          {
            id: "started",
            header: "Started",
            width: "130px",
            cell: (entry) => (
              <span>
                {new Date(entry.at).toLocaleString("en-GB", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ),
          },
          {
            id: "service",
            header: "Service",
            width: "minmax(180px, 1fr)",
            cell: (entry) => (
              <span className="dsui-record-two">
                <span>{entry.service}</span>
                <small>{entry.adapter}</small>
              </span>
            ),
          },
          {
            id: "kind",
            header: "What ran",
            width: "minmax(200px, 1.4fr)",
            cell: (entry) => <span>{entry.kind}</span>,
          },
          {
            id: "took",
            header: "Took",
            width: "90px",
            cell: (entry) => <span>{millis(entry.took)}</span>,
          },
          {
            id: "outcome",
            header: "Outcome",
            width: "110px",
            cell: (entry) => (
              <span
                className="mon-outcome"
                data-tone={outcomes[entry.outcome].tone}
              >
                {outcomes[entry.outcome].label}
              </span>
            ),
          },
        ]}
      />
    </Panel>
  );
}
