import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { useEffect, useState } from "react";

interface TimelineRun {
  id: string;
  job: string;
  status: string;
  tone: string;
  label: string;
  startMs: number;
  endMs: number | null;
  jobPath?: string;
}

interface TimelineData {
  total24h: number;
  failed24h: number;
  runs: readonly TimelineRun[];
  schedules: readonly { job: string; nextMs: number }[];
}

const toneColor: Record<string, string> = {
  healthy: "var(--color-healthy)",
  unavailable: "var(--color-unavailable)",
  queued: "var(--color-queued)",
  info: "var(--color-info)",
};

function formatClock(ms: number) {
  return new Date(ms).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDuration(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  return min < 60
    ? `${min}m ${sec % 60}s`
    : `${Math.floor(min / 60)}h ${min % 60}m`;
}

export default function RunTimelineView({ client, node }: ComponentProps) {
  const rawProps = (
    node as {
      props?: {
        source?: { resourceId: string; input?: Record<string, unknown> };
      };
    }
  )?.props;
  const source = rawProps?.source;
  const [hours, setHours] = useState(6);
  const [data, setData] = useState<TimelineData>();

  useEffect(() => {
    if (!source) return;
    if (client.watchResource) {
      return client.watchResource(source, (res) =>
        setData(res as TimelineData),
      );
    }
    let active = true;
    client
      .executeResource(source)
      .then((res) => {
        if (active) setData(res as TimelineData);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [client, source]);

  const now = Date.now();
  const past = hours * 3_600_000;
  const ahead = past / 5;
  const from = now - past;
  const span = past + ahead;
  const place = (at: number) => ((at - from) / span) * 100;

  const inside = (data?.runs ?? []).filter((run) => (run.endMs ?? now) >= from);
  const names = [...new Set(inside.map((r) => r.job))];
  const failedFirst = (job: string) =>
    inside.some((r) => r.job === job && r.status === "FAILURE") ? 0 : 1;
  names.sort((a, b) => failedFirst(a) - failedFirst(b) || a.localeCompare(b));

  const step = hours <= 1 ? 0.25 : hours <= 6 ? 1 : 4;
  const marks: number[] = [];
  const first = new Date(from);
  first.setMinutes(0, 0, 0);
  for (let at = first.getTime(); at <= now + ahead; at += step * 3_600_000) {
    if (at >= from) marks.push(at);
  }

  return (
    <section className="overflow-hidden rounded-[14px] border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
        <h2 className="m-0 text-[13px] font-semibold text-primary">
          Run timeline
        </h2>
        <div className="flex items-center gap-3">
          {data ? (
            <small className="text-[12px] text-muted">
              {data.total24h} runs in 24 hours, {data.failed24h} failed
            </small>
          ) : null}
          <div className="dsui-segments">
            {[
              { value: 1, label: "1 h" },
              { value: 6, label: "6 h" },
              { value: 24, label: "24 h" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={hours === opt.value}
                onClick={() => setHours(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="p-3.5">
        {!names.length ? (
          <p className="m-0 py-6 text-center text-[12.5px] text-muted">
            No runs in the last {hours} {hours === 1 ? "hour" : "hours"}.
          </p>
        ) : (
          <div className="grid gap-1.5">
            <div
              className="grid grid-cols-[170px_minmax(0,1fr)] items-center gap-3 pb-1 text-[11px] text-text-faint"
              aria-hidden="true"
            >
              <span />
              <span className="relative h-4">
                {marks.map((at) => (
                  <small
                    key={at}
                    className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10.5px]"
                    style={{ left: `${place(at)}%` }}
                  >
                    {formatClock(at)}
                  </small>
                ))}
              </span>
            </div>
            {names.map((job) => {
              const own = inside.filter((r) => r.job === job);
              const jobPath = own.find((r) => r.jobPath)?.jobPath;
              const nextTicks = (data?.schedules ?? []).filter(
                (s) =>
                  s.job === job && s.nextMs > now && s.nextMs <= now + ahead,
              );
              return (
                <div
                  key={job}
                  className="grid grid-cols-[170px_minmax(0,1fr)] items-center gap-3"
                >
                  {jobPath ? (
                    <button
                      type="button"
                      title={job}
                      className="cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[12.5px] font-medium text-secondary hover:text-primary"
                      onClick={() => client.navigate(jobPath)}
                    >
                      {job}
                    </button>
                  ) : (
                    <span
                      title={job}
                      className="truncate text-[12.5px] font-medium text-secondary"
                    >
                      {job}
                    </span>
                  )}
                  <span className="relative h-5 rounded-md bg-inset">
                    <i
                      className="absolute bottom-0 top-0 w-px bg-border-strong"
                      style={{ left: `${place(now)}%` }}
                    />
                    {nextTicks.map((tick) => (
                      <i
                        key={tick.nextMs}
                        title={`Scheduled for ${formatClock(tick.nextMs)}`}
                        className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text-faint"
                        style={{ left: `${place(tick.nextMs)}%` }}
                      />
                    ))}
                    {own.map((run) => {
                      const left = Math.max(0, place(run.startMs));
                      const right = place(run.endMs ?? now);
                      const width = Math.max(0.6, right - left);
                      const dur = formatDuration(
                        (run.endMs ?? now) - run.startMs,
                      );
                      return (
                        <button
                          key={run.id}
                          type="button"
                          title={`${run.job} · ${run.label} · ${formatClock(run.startMs)} (${dur})`}
                          aria-label={`${run.job}, ${run.label}, ${dur}`}
                          className="absolute top-1 h-3 cursor-pointer rounded-[3px] border-0 p-0 transition-opacity hover:opacity-85"
                          style={{
                            left: `${left}%`,
                            width: `${width}%`,
                            minWidth: 5,
                            background:
                              toneColor[run.tone] ?? "var(--color-info)",
                          }}
                          onClick={() =>
                            client.navigate(
                              `/runs/${encodeURIComponent(run.id)}`,
                            )
                          }
                        />
                      );
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
