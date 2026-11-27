/*
 * Starting dbt. Locally it runs a command on this host; in dbt Cloud it
 * triggers a job with its steps replaced. The nodes a selection would run are
 * shown before anything starts.
 */
import { Button, Input, Modal, notify, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Art } from "../shared/art";
import { Glyph } from "../shared/glyphs";
import { Segments } from "../shared/list";
import { mode } from "./mode";
import { type Command, commandLine, jobs, plan } from "./runs";

const commands: Command[] = ["build", "run", "test", "compile"];

export function RunDialog({
  selection = "",
  jobId,
  onClose,
}: {
  selection?: string;
  jobId?: string;
  onClose: () => void;
}) {
  const cloud = mode === "cloud";
  const [job, setJob] = useState(jobId ?? jobs[1]?.id ?? "");
  const chosen = jobs.find((item) => item.id === job);
  const [command, setCommand] = useState<Command>(
    jobId ? (chosen?.command ?? "build") : "build",
  );
  const [select, setSelect] = useState(
    selection || (jobId ? (chosen?.select ?? "") : ""),
  );
  const [target, setTarget] = useState("dev");
  const [full, setFull] = useState(false);
  const planned = plan(command, select.trim() || undefined);
  const line = commandLine({
    command,
    select: select.trim() || undefined,
    target: cloud ? undefined : target,
    fullRefresh: full,
  });
  const nothing =
    Boolean(select.trim()) && !(planned.models.length || planned.tests.length);
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={cloud ? "Run a job" : "Run dbt"}
    >
      <div className="ax-app ax-modal db-modal">
        <div className="db-modal-title">
          <Art name="runs" size={40} />
          <div>
            <strong>{cloud ? chosen?.name : "On this host"}</strong>
            <small>
              {cloud
                ? "The command below replaces the job's steps for this run."
                : "DSUI keeps the result in this service's run history."}
            </small>
          </div>
        </div>
        {cloud ? (
          <div className="ax-field">
            <span>Job</span>
            <Select
              ariaLabel="Job"
              value={job}
              onValueChange={setJob}
              options={jobs.map((item) => ({
                value: item.id,
                label: item.name,
                description: item.environment,
              }))}
            />
          </div>
        ) : null}
        <Segments
          label="Command"
          value={command}
          onChange={setCommand}
          options={commands.map((value) => ({ value, label: value }))}
        />
        <div className="ax-field">
          <span>Select (empty runs everything)</span>
          <Input
            aria-label="Select"
            placeholder="fct_invoices+   tag:finance   1+dim_customers"
            value={select}
            onChange={(event) => setSelect(event.target.value)}
            spellCheck={false}
          />
        </div>
        <div className="db-plan" role="status" data-problem={nothing}>
          {nothing ? (
            "This selection matches nothing."
          ) : command === "compile" ? (
            `Compiles ${planned.models.length} models`
          ) : (
            <>
              Runs <strong>{planned.models.length}</strong> models, seeds and
              snapshots and <strong>{planned.tests.length}</strong> tests
            </>
          )}
        </div>
        <div className="db-options">
          {cloud ? null : (
            <div className="ax-field">
              <span>Target</span>
              <Select
                ariaLabel="Target"
                value={target}
                onValueChange={setTarget}
                options={["dev", "ci", "prod"].map((value) => ({
                  value,
                  label: value,
                }))}
              />
            </div>
          )}
          <label>
            <input
              type="checkbox"
              checked={full}
              onChange={(event) => setFull(event.target.checked)}
            />
            Full refresh: rebuild incremental models from scratch
          </label>
        </div>
        {target === "prod" && !cloud ? (
          <p className="db-warning">
            <Glyph name="alert" size={14} />
            This writes to production.
          </p>
        ) : null}
        <code className="db-command">{line}</code>
        <footer>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={
              full || (target === "prod" && !cloud) ? "danger" : "default"
            }
            disabled={nothing}
            onClick={() => {
              notify.success("Run started (prototype)", { description: line });
              onClose();
            }}
          >
            <Glyph name="play" size={13} />
            Run
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
