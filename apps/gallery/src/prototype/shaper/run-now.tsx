/*
 * Run now: a confirmation, because the SQL can change data, then one result for
 * each statement. Shaper stops at the first that fails.
 */
import { Button, Modal } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Source } from "../shared/source";
import { runNow, statementsOf, type Task } from "./data";
import { duration } from "./parts";

export function RunResults({
  outcome,
}: {
  outcome: ReturnType<typeof runNow>;
}) {
  const failed = outcome.results.find((result) => result.error);
  const skipped = outcome.total - outcome.results.length;
  return (
    <div className="sx-results">
      <p className="sx-verdict" data-failed={Boolean(failed)} role="status">
        <Glyph name={failed ? "alert" : "check"} size={15} />
        {failed
          ? `Failed at statement ${outcome.results.length} of ${outcome.total}`
          : `All ${outcome.total} ${outcome.total === 1 ? "statement" : "statements"} succeeded`}
      </p>
      <ol>
        {outcome.results.map((result, index) => (
          <li key={result.sql} data-failed={Boolean(result.error)}>
            <details open={Boolean(result.error)}>
              <summary>
                <i
                  className="ax-dot"
                  data-state={result.error ? "failed" : "success"}
                />
                <b>{index + 1}</b>
                <code>{result.sql.split("\n")[0]}</code>
                <small>{duration(result.ms)}</small>
              </summary>
              <Source name="statement.sql" text={result.sql} />
              {result.error ? (
                <pre className="sx-error">{result.error}</pre>
              ) : (
                <table className="sx-detail">
                  <thead>
                    <tr>
                      {result.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row) => (
                      <tr key={row.join("|")}>
                        {row.map((cell, at) => (
                          <td key={result.columns[at]}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </details>
          </li>
        ))}
      </ol>
      {skipped ? (
        <p className="ax-muted">
          {skipped} later {skipped === 1 ? "statement was" : "statements were"}{" "}
          not run.
        </p>
      ) : null}
    </div>
  );
}

export function RunDialog({
  task,
  content = task.content,
  onClose,
}: {
  task: Task;
  content?: string;
  onClose: () => void;
}) {
  const [outcome, setOutcome] = useState<ReturnType<typeof runNow>>();
  const count = statementsOf(content).length;
  const edited = content !== task.content;
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={`Run ${task.name} now?`}
      description={`Runs ${count} ${count === 1 ? "statement" : "statements"} on Shaper${edited ? " from your unsaved SQL" : ""}. Changes they make to data stay. The task's last run and schedule do not change.`}
    >
      <div className="ax-app ax-modal sx-modal sx-run">
        {outcome ? (
          <RunResults outcome={outcome} />
        ) : (
          <Source name="task.sql" text={content} />
        )}
        <footer>
          <Button variant="secondary" onClick={onClose}>
            {outcome ? "Close" : "Cancel"}
          </Button>
          <Button onClick={() => setOutcome(runNow(task, content))}>
            <Glyph name="play" />
            {outcome ? "Run again" : "Run now"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
