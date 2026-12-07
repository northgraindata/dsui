/* dbt Cloud's jobs: what runs on its own, and running one by hand. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Empty, Search, Toolbar, useRemembered } from "../shared/list";
import { Row, RowControls } from "../shared/row";
import { Strip } from "../shared/strip";
import { hms, stamp, stampSeconds } from "../shared/time";
import { IconButton, Panel } from "../shared/ui";
import { Header } from "./parts";
import { RunDialog } from "./run-dialog";
import { commandLine, jobs, runs } from "./runs";
import { runStates } from "./states";

export function Jobs() {
  const [search, setSearch] = useRemembered("dbt:jobs", "");
  const [dialog, setDialog] = useState<string>();
  const rows = jobs.filter((job) =>
    job.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <Header
        art="jobs"
        title="Jobs"
        actions={
          <Button onClick={() => setDialog("")}>
            <Glyph name="play" />
            Run a job
          </Button>
        }
      />
      <Toolbar>
        <Search label="Search jobs" value={search} onChange={setSearch} />
      </Toolbar>
      <Panel flush>
        <div className="ax-table db-job-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Job</span>
            <span>Runs</span>
            <span>Latest run</span>
            <span>Recent runs</span>
            <span />
          </div>
          {rows.map((job) => {
            const own = runs.filter((run) => run.job === job.id);
            const newest = own[0];
            const [label, tone] = newest
              ? runStates[newest.status]
              : ["No runs", "none"];
            const recent = own.slice(0, 14).reverse();
            return (
              <Row
                key={job.id}
                to={`/runs?job=${job.id}`}
                label={`${job.name}, ${label}`}
              >
                <i
                  className="ax-dot"
                  data-state={tone}
                  role="img"
                  aria-label={label}
                />
                <span className="db-two">
                  <strong>{job.name}</strong>
                  <small title={commandLine(job)}>
                    {job.environment} · {commandLine(job)}
                  </small>
                </span>
                <span className="db-two">
                  <span>{job.cronText}</span>
                  <small>{job.cron ?? ""}</small>
                </span>
                <span className="db-two">
                  <span>{newest ? stamp(newest.started) : "—"}</span>
                  <small>{label}</small>
                </span>
                <Strip
                  empty="No runs"
                  summary={`Last ${recent.length} runs: ${recent.filter((run) => run.status === "error").length} failed`}
                  marks={recent.map((run) => ({
                    id: run.id,
                    tone: runStates[run.status][1],
                    tip: (
                      <>
                        <strong>{runStates[run.status][0]}</strong>
                        <span>{stampSeconds(run.started)}</span>
                        <span>{hms(run.seconds)}</span>
                      </>
                    ),
                  }))}
                />
                <RowControls>
                  <IconButton
                    icon="play"
                    label={`Run ${job.name}`}
                    onClick={() => setDialog(job.id)}
                  />
                </RowControls>
              </Row>
            );
          })}
        </div>
        {rows.length ? null : <Empty filtered onClear={() => setSearch("")} />}
      </Panel>
      {dialog === undefined ? null : (
        <RunDialog
          jobId={dialog || undefined}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  );
}
