import { Surface } from "@northgraindata/dsui-ui";
import NumberFlow from "@number-flow/react";
import { useEffect, useState } from "react";
import type { ValueProps } from "../primitives/value";
import { type ComponentProps, componentProps } from "../runtime";
import { LiveDuration } from "./live-duration";

export function Value({ client, node, context }: ComponentProps) {
  const props = componentProps<ValueProps>(node);
  // Boxed, so a loaded result without the field differs from not loaded yet.
  const [loaded, setLoaded] = useState<{ value: unknown }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!props?.source) return;
    let active = true;
    client
      .executeResource(props.source)
      .then((result) => {
        if (!active) return;
        if (result && typeof result === "object" && !Array.isArray(result))
          setLoaded({
            value: (result as Record<string, unknown>)[props.field],
          });
        else setError("Could not load value");
      })
      .catch(
        (cause) =>
          active &&
          setError(
            cause instanceof Error ? cause.message : "Could not load value",
          ),
      );
    return () => {
      active = false;
    };
  }, [client, props?.field, props?.source]);
  if (!props) return null;
  if (!props.source) {
    const resolved = props.field
      .split(".")
      .reduce<unknown>(
        (current, key) =>
          current && typeof current === "object"
            ? (current as Record<string, unknown>)[key]
            : undefined,
        context,
      );
    return renderValue(resolved, props.format, props.fallback);
  }
  if (error)
    return (
      <span className="text-unavailable" role="alert">
        {error}
      </span>
    );
  if (!loaded)
    return (
      <Surface className="p-0 text-[12px] text-secondary" aria-busy="true">
        Loading…
      </Surface>
    );
  return renderValue(loaded.value, props.format, props.fallback);
}

function renderValue(
  value: unknown,
  format: ValueProps["format"],
  fallback: string | undefined,
) {
  if (format === "duration") {
    if (typeof value === "string" && Number.isFinite(Date.parse(value)))
      return <LiveDuration startedAt={value} active />;
    return <span>{fallback ?? "None"}</span>;
  }
  const effective = value ?? fallback;
  if (
    typeof effective === "number" &&
    Number.isFinite(effective) &&
    format !== "bytes"
  ) {
    return (
      <NumberFlow
        value={effective}
        transformTiming={{ duration: 220, easing: "ease-out" }}
      />
    );
  }
  return (
    <span className="[overflow-wrap:anywhere]">
      {formatValue(effective, format)}
    </span>
  );
}

export default Value;

function formatValue(value: unknown, format: ValueProps["format"]): string {
  if (value === null || value === undefined) return "—";
  if (format === "number" && typeof value === "number")
    return value.toLocaleString("en-US");
  if (format === "bytes" && typeof value === "number") {
    const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
    let size = value;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) {
      size /= 1024;
      unit += 1;
    }
    return `${unit && size < 100 ? size.toFixed(1) : Math.round(size)} ${units[unit]}`;
  }
  return String(value);
}
