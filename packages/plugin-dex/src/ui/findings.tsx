import type { Finding, RunDetail } from "../contract";
import { ui } from "./host-ui";
import { React } from "./react";

const isProblem = (finding: Finding) => finding.severity !== "low";
const SEVERITY_TONES: Record<string, string> = {
  critical: "unavailable",
  high: "unavailable",
  medium: "warning",
  low: "muted",
};

export function Findings({ run }: { run: RunDetail }) {
  const { Button, Panel, RecordRows } = ui;
  const [showLow, setShowLow] = React.useState(false);
  const problems = run.findings.filter(isProblem);
  const low = run.findings.filter((finding) => !isProblem(finding));
  const shown = showLow ? run.findings : problems;
  const lowTotal = run.findingCount - run.problemCount;
  const active = run.status === "queued" || run.status === "running";
  return (
    <Panel
      title={`Problems (${run.problemCount})`}
      flush={shown.length > 0}
      aside={
        low.length > 0 ? (
          <Button
            size="small"
            variant="ghost"
            onClick={() => setShowLow(!showLow)}
          >
            {showLow ? "Hide" : "Show"} {lowTotal} low severity
          </Button>
        ) : undefined
      }
    >
      {shown.length > 0 ? (
        <RecordRows
          items={shown}
          keyOf={(finding) =>
            `${finding.source}/${finding.code}/${finding.identifier}/${finding.column}/${finding.detail}`
          }
          minWidth={560}
          columns={[
            {
              id: "severity",
              header: "Severity",
              width: "110px",
              cell: (finding) => (
                <span
                  className="dx-state"
                  data-tone={SEVERITY_TONES[finding.severity] ?? "muted"}
                >
                  {finding.severity}
                </span>
              ),
            },
            {
              id: "what",
              header: "Finding",
              width: "minmax(220px, 1fr)",
              cell: (finding) => (
                <>
                  {finding.identifier ?? finding.axis}
                  {finding.column ? `.${finding.column}` : ""}
                  <span className="dx-sub">{finding.detail}</span>
                  <span className="dx-sub">
                    {finding.source === "verify" ? "Verify" : "Drift"} ·{" "}
                    {finding.axis} · {finding.code}
                  </span>
                </>
              ),
            },
          ]}
        />
      ) : (
        <p className="dx-muted">
          {active ? "Checking…" : "No problems in the checks that ran."}
        </p>
      )}
      {run.findings.length < run.findingCount && (
        <p className="dx-muted">
          Showing {run.findings.length} of {run.findingCount} findings, worst
          first.
        </p>
      )}
      {run.notChecked.length > 0 && (
        <details className="dx-details">
          <summary>Dex could not check ({run.notChecked.length})</summary>
          <ul>
            {run.notChecked.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}
