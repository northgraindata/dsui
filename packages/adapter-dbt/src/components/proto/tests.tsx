/* How a resource's tests did, in one line. */
import { Glyph } from "../docs/marks";

export interface TestCounts {
  total: number;
  pass: number;
  fail: number;
  warn: number;
  skipped: number;
}

export function TestCount({ counts }: { counts: TestCounts }) {
  const { total, pass, fail, warn, skipped } = counts;
  if (!total) return <span className="ax-muted">No tests</span>;
  const other = total - pass - fail - warn;
  const [tone, text] = fail
    ? ["unavailable", `${fail} failed`]
    : warn
      ? ["warning", `${warn} warn`]
      : other
        ? ["skipped", `${other} ${skipped === other ? "skipped" : "not run"}`]
        : ["healthy", `${pass} passed`];
  return (
    <span
      className="db-tests"
      data-state={tone}
      title={`${pass} of ${total} passed`}
    >
      <Glyph name={tone === "healthy" ? "check" : "alert"} size={12} />
      {text}
    </span>
  );
}
