/* What both health pages say the same way. */

import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import type { z } from "@northgraindata/dsui-plugin-sdk";
import type { StripBucket } from "./contract";
import { ui } from "./host-ui";
import { React } from "./react";

export type Client = ComponentProps["client"];
export type Health = "healthy" | "warning" | "unavailable" | "unknown";

export const healthNames: Record<Health | "maintenance", string> = {
  healthy: "Healthy",
  warning: "Warning",
  unavailable: "Unavailable",
  unknown: "Not checked yet",
  maintenance: "Maintenance",
};

const tones: Record<Health | "maintenance", string> = {
  healthy: "healthy",
  warning: "warning",
  unavailable: "unavailable",
  unknown: "muted",
  maintenance: "running",
};

export const percent = (value: number | null) => {
  if (value === null) return "-";
  // Floored, so that 99.999 never reads as a clean 100.
  const floored = Math.floor(value * 100) / 100;
  return `${floored >= 100 ? "100" : floored.toFixed(2)}%`;
};

export const clock = (time: number, seconds = false) =>
  new Date(time).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  });

/** "Today 13:05", "Yesterday 09:10" or "Nov 3 09:10". */
export function stamp(time: number, now = Date.now()) {
  const day = (value: number) => new Date(value).toDateString();
  if (day(time) === day(now)) return `Today ${clock(time)}`;
  if (day(time) === day(now - 86_400_000)) return `Yesterday ${clock(time)}`;
  return `${new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${clock(time)}`;
}

export function duration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function State({
  health,
  maintenance = false,
}: {
  health: Health;
  maintenance?: boolean;
}) {
  const shown = maintenance ? "maintenance" : health;
  return (
    <span className="hl-state" data-tone={tones[shown]}>
      {healthNames[shown]}
    </span>
  );
}

export function HistoryStrip({
  name,
  buckets,
  fill = false,
}: {
  name: string;
  buckets: readonly StripBucket[];
  fill?: boolean;
}) {
  const { Strip } = ui;
  return (
    <Strip
      fill={fill}
      summary={`${name} history. Grey bars have no measurement.`}
      marks={buckets.map((bucket) => ({
        id: bucket.time,
        tone: tones[bucket.health ?? "unknown"],
        tip: (
          <>
            <strong>
              {bucket.health ? healthNames[bucket.health] : "No data"}
            </strong>
            <span>{stamp(bucket.time)}</span>
            {bucket.latencyMs === null ? null : (
              <span>{Math.round(bucket.latencyMs)} ms</span>
            )}
          </>
        ),
      }))}
    />
  );
}

/** Reads a resource, keeps it fresh and parses it with the server's schema. */
export function useResource<S extends z.ZodTypeAny>(
  client: Client,
  resourceId: string,
  input: Record<string, unknown>,
  schema: S,
) {
  const key = JSON.stringify(input);
  const [data, setData] = React.useState<z.output<S>>();
  const [error, setError] = React.useState<string>();
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    const update = (value: unknown) => {
      if (!active) return;
      const parsed = schema.safeParse(value);
      if (parsed.success) {
        setData(parsed.data);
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
  }, [client, resourceId, key, schema, revision]);
  return { data, error, reload: () => setRevision((value) => value + 1) };
}

/** Runs an action and reports why it failed. */
export function useAction(client: Client, done: () => void) {
  const [error, setError] = React.useState<string>();
  const run = async (actionId: string, input: Record<string, unknown>) => {
    setError(undefined);
    try {
      const result = await client.executeAction({ actionId, input });
      if (result.status === "error")
        setError(result.message ?? "The action failed.");
      else done();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The action failed.");
    }
  };
  return { error, run };
}
