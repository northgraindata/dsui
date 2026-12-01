/* A state, said in words and colour. */
export type Tone =
  | "healthy"
  | "unavailable"
  | "warning"
  | "info"
  | "queued"
  | "skipped"
  | "muted";

export function StatusPill({ tone, label }: { tone?: string; label: string }) {
  return (
    <span className="dsui-record-pill" data-tone={tone ?? "muted"}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

/** The state as a dot alone; its words are read by screen readers. */
export function StatusDot({ tone, label }: { tone?: string; label: string }) {
  return (
    <span
      className="dsui-record-dot"
      data-tone={tone ?? "muted"}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}
