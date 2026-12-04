/* Host resources: what is running out, how it got there and who is using it. */
import { useState } from "react";
import { Art } from "../shared/art";
import { Calm, FailingNow, type Failure } from "../shared/failures";
import { bytes, millis } from "../shared/format";
import { LineChart } from "../shared/line-chart";
import { Segments } from "../shared/list";
import { Gauges } from "../shared/record-parts";
import { RecordTable } from "../shared/record-table";
import { Bar } from "../shared/records";
import { Strip } from "../shared/strip";
import { ago, clock, stamp } from "../shared/time";
import { Header, Panel } from "../shared/ui";
import {
  activity,
  host,
  level,
  type Metric,
  processes,
  spans,
  state,
  volumes,
  type Window,
  windows,
} from "./data";

const HERE = "/plugins/monitoring/overview";
/* The thresholds the plugin already colors disks by. */
const WARN = 0.8;
const BAD = 0.9;

const percent = (share: number) => `${Math.round(share * 100)}%`;
function toneOf(share: number) {
  if (share >= BAD) return "bad";
  return share >= WARN ? "warn" : "accent";
}

/* The last hour in twelve marks. */
const marks = (metric: Metric, limit: number) =>
  Array.from({ length: 12 }, (_, index) => {
    const now = Date.now();
    const value = level(metric, now - (11 - index) * 300_000, now);
    const at = ago((11 - index) * 5);
    return {
      id: index,
      tone: value >= limit ? "failed" : "success",
      tip: (
        <>
          <strong>{clock(at)}</strong>
          <span>
            {metric === "cpu"
              ? `load ${value.toFixed(1)}`
              : `${Math.round(value)}% used`}
          </span>
        </>
      ),
    };
  });

/** Only what is past its threshold; an empty list is a calm host. */
function problems(): Failure[] {
  const found: Failure[] = [];
  const add = (item: Omit<Failure, "streak" | "actions">) =>
    found.push({ ...item, streak: 0, actions: null });
  /* Opening a problem names who is using the most of what ran out. */
  const top = (pick: "cpu" | "ram") =>
    [...processes]
      .sort((a, b) => b[pick] - a[pick])
      .slice(0, 3)
      .map(
        (item) =>
          `${item.service} (${item.adapter}, PID ${item.pid}): ${pick === "cpu" ? `${item.cpu.toFixed(1)}% CPU` : bytes(item.ram)}`,
      );
  for (const volume of volumes) {
    const share = volume.used / volume.total;
    if (share < WARN) continue;
    add({
      id: volume.mount,
      title: `${volume.mount} volume is ${percent(share)} full`,
      cause: `${bytes(volume.total - volume.used)} left of ${bytes(volume.total)}`,
      detail: volume.path,
      log: [`${bytes(volume.used)} used at ${volume.path}`],
      strip: <Strip marks={marks("disk", 90)} summary="Disk use, last hour" />,
    });
  }
  const memory = host.memoryUsed / host.memoryTotal;
  if (memory >= WARN)
    add({
      id: "memory",
      title: `Memory is ${percent(memory)} used`,
      cause: `${bytes(host.memoryTotal - host.memoryUsed)} available of ${bytes(host.memoryTotal)}`,
      detail: `Largest adapter: ${processes[0]?.service} with ${bytes(processes[0]?.ram ?? 0)}`,
      strip: <Strip marks={marks("memory", 80)} summary="Memory, last hour" />,
      log: top("ram"),
    });
  if (host.load[0] > host.cores)
    add({
      id: "load",
      title: `More work waiting than the ${host.cores} cores can run`,
      cause: `Load ${host.load.map((value) => value.toFixed(1)).join(" / ")} over 1, 5 and 15 minutes`,
      detail: `Busiest adapter: ${processes[0]?.service} at ${processes[0]?.cpu}% CPU`,
      strip: (
        <Strip marks={marks("cpu", host.cores)} summary="Load, last hour" />
      ),
      log: top("cpu"),
    });
  return found;
}

function Now() {
  const issues = problems();
  if (state === "empty") return null;
  return issues.length ? (
    <FailingNow
      title="Needs attention"
      total={issues.length}
      failures={issues}
      all={{ label: "Settings", path: "/plugins/monitoring/settings" }}
    />
  ) : (
    <Calm
      title="The host has room"
      text={`Memory, disks and load are all under their limits. Up ${host.hostUptime}.`}
      action={{ label: "Settings", path: "/plugins/monitoring/settings" }}
    />
  );
}

function Figures() {
  const busiest = [...volumes].sort(
    (a, b) => b.used / b.total - a.used / a.total,
  )[0] as (typeof volumes)[number];
  const memory = host.memoryUsed / host.memoryTotal;
  const disk = busiest.used / busiest.total;
  return (
    <Gauges
      items={[
        {
          label: "CPU load",
          value: host.load[0].toFixed(2),
          note: `${host.cores} cores, 1 minute average`,
          share: Math.min(1, host.load[0] / host.cores),
          path: HERE,
        },
        {
          label: "Memory",
          value: percent(memory),
          note: `${bytes(host.memoryUsed)} of ${bytes(host.memoryTotal)}`,
          share: memory,
          path: HERE,
        },
        {
          label: `Disk ${busiest.mount}`,
          value: percent(disk),
          note: `${bytes(busiest.total - busiest.used)} free`,
          share: disk,
          path: HERE,
        },
        {
          label: "DSUI",
          value: bytes(host.processMemory),
          note: `Running ${host.processUptime}`,
          path: HERE,
        },
      ]}
    />
  );
}

const limits: Record<Metric, { value: number; label: string }> = {
  cpu: { value: host.cores, label: `${host.cores} cores` },
  memory: { value: WARN * 100, label: "80%" },
  disk: { value: BAD * 100, label: "90%" },
};

const share = (value: number) => `${Math.round(value)}%`;
const shows: Record<Metric, (value: number) => string> = {
  cpu: (value) => value.toFixed(1),
  memory: share,
  disk: share,
};

/** Seconds matter within the hour, days beyond one. */
function moment(window: Window) {
  return (time: number) => {
    const at = new Date(time);
    if (window === "7d")
      return at.toLocaleDateString("en", { weekday: "short", day: "numeric" });
    return clock(at, window === "5m");
  };
}

function History() {
  const [metric, setMetric] = useState<Metric>("cpu");
  const [window, setWindow] = useState<Window>("5m");
  return (
    <Panel
      title="History"
      aside={
        <span className="mon-controls">
          <Segments
            label="Value"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "cpu", label: "CPU load" },
              { value: "memory", label: "Memory" },
              { value: "disk", label: "Disk" },
            ]}
          />
          <Segments
            label="Time window"
            value={window}
            onChange={setWindow}
            options={windows.map((value) => ({ value, label: value }))}
          />
        </span>
      }
    >
      <LineChart
        label={metric === "cpu" ? "CPU load" : metric}
        read={(time, now) => level(metric, time, now)}
        span={spans[window] * 1000}
        show={shows[metric]}
        stamp={moment(window)}
        limit={limits[metric]}
        {...(metric === "cpu" ? {} : { max: 100 })}
      />
    </Panel>
  );
}

function Volumes() {
  return (
    <Panel title="Volumes" flush>
      <RecordTable
        items={volumes}
        keyOf={(volume) => volume.path}
        minWidth={520}
        fields={[
          {
            id: "volume",
            header: "Volume",
            width: "minmax(180px, 1fr)",
            cell: (volume) => (
              <span className="rx-two">
                <strong>{volume.mount}</strong>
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
                <Bar
                  share={share}
                  tone={toneOf(share)}
                  label={`${percent(share)} used`}
                />
              );
            },
          },
          {
            id: "free",
            header: "Free",
            width: "110px",
            cell: (volume) => bytes(volume.total - volume.used),
          },
          {
            id: "total",
            header: "Size",
            width: "100px",
            cell: (volume) => bytes(volume.total),
          },
        ]}
      />
    </Panel>
  );
}

function Processes() {
  if (!processes.length) return null;
  return (
    <Panel title="Adapter processes" flush>
      <RecordTable
        items={processes}
        keyOf={(process) => String(process.pid)}
        minWidth={520}
        fields={[
          {
            id: "service",
            header: "Service",
            width: "minmax(200px, 1fr)",
            cell: (process) => (
              <span className="rx-two">
                <strong>{process.service}</strong>
                <small>{process.adapter}</small>
              </span>
            ),
          },
          {
            id: "pid",
            header: "PID",
            width: "90px",
            cell: (process) => <code>{process.pid}</code>,
          },
          {
            id: "cpu",
            header: "CPU",
            width: "90px",
            cell: (process) => `${process.cpu.toFixed(1)}%`,
          },
          {
            id: "memory",
            header: "Memory",
            width: "100px",
            cell: (process) => bytes(process.ram),
          },
        ]}
      />
    </Panel>
  );
}

const outcomes: Record<string, { label: string; tone: string }> = {
  success: { label: "Succeeded", tone: "success" },
  error: { label: "Failed", tone: "failed" },
  active: { label: "Running", tone: "running" },
};

function Activity() {
  if (!activity.length) return null;
  return (
    <Panel title="Recent activity" flush>
      <RecordTable
        items={activity}
        keyOf={(entry) => entry.id}
        minWidth={700}
        fields={[
          {
            id: "started",
            header: "Started",
            width: "120px",
            cell: (entry) => stamp(entry.at),
          },
          {
            id: "service",
            header: "Service",
            width: "minmax(180px, 1fr)",
            cell: (entry) => (
              <span className="rx-two">
                <strong>{entry.service}</strong>
                <small>{entry.adapter}</small>
              </span>
            ),
          },
          {
            id: "kind",
            header: "What ran",
            width: "minmax(200px, 1.4fr)",
            cell: (entry) => entry.kind,
          },
          {
            id: "took",
            header: "Took",
            width: "90px",
            cell: (entry) => millis(entry.took),
          },
          {
            id: "outcome",
            header: "Outcome",
            width: "110px",
            cell: (entry) => {
              const outcome = outcomes[entry.outcome] ?? {
                label: entry.outcome,
                tone: "none",
              };
              return (
                <span className="mon-outcome" data-tone={outcome.tone}>
                  {outcome.label}
                </span>
              );
            },
          },
        ]}
      />
    </Panel>
  );
}

export function Home() {
  return (
    <>
      <Header art={<Art name="storage" size={52} />} title="Host resources" />
      <Now />
      <Figures />
      <History />
      <Volumes />
      <Processes />
      <Activity />
    </>
  );
}
