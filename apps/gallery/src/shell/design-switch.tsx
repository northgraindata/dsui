import { useEffect, useState } from "react";

export type Design = "old" | "new";
const KEY = "dsui-gallery-design";

function initial(): Design {
  const requested = new URLSearchParams(location.search).get("design");
  if (requested === "old" || requested === "new") return requested;
  try {
    return sessionStorage.getItem(KEY) === "new" ? "new" : "old";
  } catch {
    return "old";
  }
}

export function useDesign() {
  const [design, setDesign] = useState(initial);
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, design);
    } catch {
      // Private windows may refuse storage; the switch still works.
    }
  }, [design]);
  return [design, setDesign] as const;
}

export function DesignSwitch({
  design,
  onChange,
}: {
  design: Design;
  onChange: (design: Design) => void;
}) {
  return (
    <fieldset className="gallery-design">
      <legend>Design</legend>
      {(["old", "new"] as const).map((value) => (
        <button
          type="button"
          key={value}
          aria-pressed={design === value}
          onClick={() => onChange(value)}
        >
          {value === "old" ? "Old" : "New"}
        </button>
      ))}
    </fieldset>
  );
}

/** Reloads, because a prototype's data is built once. */
export function StoredChoice({
  label,
  storageKey,
  options,
}: {
  label: string;
  storageKey: string;
  /** The first one is the default. */
  options: [value: string, text: string][];
}) {
  let current = options[0]?.[0];
  try {
    current = sessionStorage.getItem(storageKey) ?? current;
  } catch {
    // Without storage the prototype always shows its default.
  }
  return (
    <label>
      {label}
      <select
        value={current}
        onChange={(event) => {
          try {
            sessionStorage.setItem(storageKey, event.target.value);
          } catch {
            return;
          }
          const search = new URLSearchParams(location.search);
          search.set("shell", "1");
          search.set("design", "new");
          location.search = search.toString();
        }}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FailureSwitch() {
  return (
    <StoredChoice
      label="Failures"
      storageKey="dsui-prototype-failing"
      options={[
        ["some", "some"],
        ["none", "none"],
      ]}
    />
  );
}

export function ClickHouseWritesSwitch() {
  return (
    <StoredChoice
      label="Connection"
      storageKey="dsui-prototype-clickhouse-writes"
      options={[
        ["write", "Read-write"],
        ["readonly", "Read-only"],
      ]}
    />
  );
}

export function SnowflakeAccessSwitch() {
  return (
    <StoredChoice
      label="Connection"
      storageKey="dsui-prototype-snowflake-access"
      options={[
        ["full", "Full access"],
        ["no-usage", "No account usage"],
        ["readonly", "Read-only"],
      ]}
    />
  );
}

export function BigQuerySwitches() {
  return (
    <>
      <StoredChoice
        label="Connection"
        storageKey="dsui-prototype-bigquery-access"
        options={[
          ["full", "Full access"],
          ["own-jobs", "Own queries only"],
          ["readonly", "Read-only"],
        ]}
      />
      <StoredChoice
        label="Billing"
        storageKey="dsui-prototype-bigquery-pricing"
        options={[
          ["on-demand", "On demand"],
          ["reservations", "Reservations"],
        ]}
      />
    </>
  );
}

export function PostgreSqlAccessSwitch() {
  return (
    <StoredChoice
      label="Connection"
      storageKey="dsui-prototype-postgresql-access"
      options={[
        ["monitor", "pg_monitor role"],
        ["limited", "Limited role"],
        ["no-statements", "No pg_stat_statements"],
      ]}
    />
  );
}

export function DuckDbConnectionSwitch() {
  return (
    <StoredChoice
      label="Connection"
      storageKey="dsui-prototype-duckdb-connection"
      options={[
        ["file", "File"],
        ["memory", "Memory"],
        ["quack", "Quack server"],
      ]}
    />
  );
}

export function DbtModeSwitch() {
  return (
    <StoredChoice
      label="Connection"
      storageKey="dsui-prototype-dbt-mode"
      options={[
        ["cloud", "Cloud"],
        ["local", "Local"],
        ["push", "CI push"],
      ]}
    />
  );
}

export function AssistantSwitch() {
  return (
    <StoredChoice
      label="Chat"
      storageKey="dsui-prototype-assistant"
      options={[
        ["approval", "Waiting for approval"],
        ["answer", "Allowed and done"],
        ["failed", "Action failed"],
        ["empty", "New chat on a failed run"],
        ["nomodel", "No model"],
      ]}
    />
  );
}

export function CodeStateSwitch() {
  return (
    <StoredChoice
      label="Code"
      storageKey="dsui-prototype-code-state"
      options={[
        ["mixed", "Mixed"],
        ["healthy", "All up to date"],
        ["first", "First fetch"],
        ["failing", "All failing"],
        ["many", "Many, long names"],
        ["none", "Nothing connected"],
      ]}
    />
  );
}

export function StatusStateSwitch() {
  return (
    <StoredChoice
      label="Pages"
      storageKey="dsui-prototype-status-state"
      options={[
        ["incident", "Open notice"],
        ["calm", "All operational"],
        ["none", "No pages yet"],
      ]}
    />
  );
}

export function HealthStateSwitch() {
  return (
    <StoredChoice
      label="Services"
      storageKey="dsui-prototype-health-state"
      options={[
        ["outage", "Outages"],
        ["calm", "All healthy"],
        ["new", "Not checked yet"],
      ]}
    />
  );
}

export function HostStateSwitch() {
  return (
    <StoredChoice
      label="Host"
      storageKey="dsui-prototype-host-state"
      options={[
        ["calm", "Calm"],
        ["disk", "Disk full"],
        ["load", "Overloaded"],
        ["empty", "No readings"],
      ]}
    />
  );
}

export function ReachabilitySwitch() {
  return (
    <StoredChoice
      label="Connections"
      storageKey="dsui-gallery-unreachable"
      options={[
        ["", "All reachable"],
        ["s3", "S3 unreachable"],
      ]}
    />
  );
}
