/*
 * Starting dbt. Locally it runs a command on this host; in dbt Cloud it
 * triggers a job with its steps replaced. What a selection would run is shown
 * before anything starts. A pushed project runs in CI, so it offers the setup.
 */

import type {
  ComponentClient,
  ComponentProps,
} from "@northgraindata/dsui-adapter-sdk";
import { copyText } from "@northgraindata/dsui-adapter-sdk/components/ui/clipboard";
import { Segments } from "@northgraindata/dsui-adapter-sdk/components/ui/segments";
import { Button, Input, Modal, notify, Select } from "@northgraindata/dsui-ui";
import { type ReactNode, useEffect, useState } from "react";
import { commandLine } from "../views/command.js";
import { CiSetup } from "./ci-setup.js";
import { Glyph } from "./docs/marks.js";
import { startRun } from "./start-run.js";
import { Styles } from "./styles.js";

interface Options {
  method: "cloud" | "local" | "push";
  jobs: { id: string; name: string }[];
  target: string;
}

const COMMANDS = ["build", "run", "test", "compile"] as const;
type Command = (typeof COMMANDS)[number];

interface Plan {
  known: boolean;
  models: number;
  tests: number;
}

const count = (value: number, one: string, more = `${one}s`) =>
  `${value} ${value === 1 ? one : more}`;

function RunDialog({
  client,
  options,
  selection = "",
  initial = "build",
  onClose,
}: {
  client: ComponentClient;
  options: Options;
  selection?: string;
  initial?: Command;
  onClose: () => void;
}) {
  const cloud = options.method === "cloud";
  const [job, setJob] = useState(options.jobs[0]?.id ?? "");
  const [command, setCommand] = useState<Command>(initial);
  const [select, setSelect] = useState(selection);
  const [target, setTarget] = useState(options.target);
  const [full, setFull] = useState(false);
  const [plan, setPlan] = useState<Plan>();
  const wanted = select.trim();

  useEffect(() => {
    let active = true;
    // Typing does not ask on every letter.
    const timer = setTimeout(() => {
      client
        .executeResource({
          resourceId: "run-plan",
          input: { command, select: wanted },
        })
        .then(
          (value) => {
            if (active) setPlan(value as Plan);
          },
          () => {
            if (active) setPlan(undefined);
          },
        );
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, command, wanted]);

  const line = commandLine({
    command,
    select: wanted,
    target: cloud ? "" : target.trim(),
    fullRefresh: full,
  });
  const nothing = Boolean(
    wanted && plan?.known && !(plan.models || plan.tests),
  );
  const production = !cloud && /^prod/i.test(target.trim());
  const start = () => {
    startRun(
      client,
      cloud
        ? {
            actionId: "trigger-job",
            input: { jobId: job, stepsOverride: [line] },
            line,
            started: "Run started",
          }
        : {
            actionId: "execute",
            input: {
              command,
              ...(wanted ? { select: wanted } : {}),
              ...(target.trim() ? { target: target.trim() } : {}),
              fullRefresh: full,
            },
            line,
            started: "Run started",
            finished: "Run finished",
          },
    );
    onClose();
  };
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={cloud ? "Run a job" : "Run dbt"}
      description={
        cloud
          ? "The command below replaces the job's steps for this run."
          : "dbt runs on the DSUI host. The result is kept in this service's run history."
      }
    >
      <form
        className="dbtx-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!nothing) start();
        }}
      >
        {cloud ? (
          <div className="dbtx-field">
            <span>Job</span>
            <Select
              ariaLabel="Job"
              value={job}
              onValueChange={setJob}
              options={options.jobs.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
            />
          </div>
        ) : null}
        <Segments
          label="Command"
          value={command}
          onChange={setCommand}
          options={COMMANDS.map((value) => ({ value, label: value }))}
        />
        <div className="dbtx-field">
          <span>Select (empty runs everything)</span>
          <Input
            aria-label="Select"
            placeholder="fct_orders+   tag:finance   1+dim_customers"
            value={select}
            onChange={(event) => setSelect(event.target.value)}
            spellCheck={false}
          />
        </div>
        <div className="dbtx-plan" role="status" data-problem={nothing}>
          {nothing
            ? "This selection matches nothing."
            : plan?.known
              ? command === "compile"
                ? `Compiles ${count(plan.models, "node")}`
                : `Runs ${[
                    plan.models
                      ? count(
                          plan.models,
                          "model, seed or snapshot",
                          "models, seeds and snapshots",
                        )
                      : "",
                    plan.tests ? count(plan.tests, "test") : "",
                  ]
                    .filter(Boolean)
                    .join(" and ")}`
              : ""}
        </div>
        {cloud ? null : (
          <div className="dbtx-field">
            <span>Target (empty uses the profile's own)</span>
            <Input
              aria-label="Target"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              spellCheck={false}
            />
          </div>
        )}
        <label className="dbtx-check">
          <input
            type="checkbox"
            checked={full}
            onChange={(event) => setFull(event.target.checked)}
          />
          Full refresh: rebuild incremental models from scratch
        </label>
        {production ? (
          <p className="dbtx-warning">This writes to production.</p>
        ) : null}
        <code className="dbtx-command">{line}</code>
        <footer>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={full || production ? "danger" : "default"}
            disabled={nothing || (cloud && !job)}
          >
            Run
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

const LABELS: Record<string, string> = {
  resource: "Run with downstream",
  test: "Run test",
};

/** The run dialog by itself, started with a selection. */
export function RunLauncher({
  client,
  selection,
  onClose,
}: {
  client: ComponentClient;
  selection: string;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<Options>();
  useEffect(() => {
    let active = true;
    client.executeResource({ resourceId: "run-options" }).then(
      (value) => {
        if (active) setOptions(value as Options);
      },
      () => notify.error("The run dialog could not be opened"),
    );
    return () => {
      active = false;
    };
  }, [client]);
  return options ? (
    <>
      <Styles />
      <RunDialog
        client={client}
        options={options}
        selection={selection}
        onClose={onClose}
      />
    </>
  ) : null;
}

export default function RunActions({ client, node }: ComponentProps) {
  const {
    place,
    select,
    open: opened,
    resourceKey,
    copy,
  } = (node.kind === "custom"
    ? (node.props.props as
        | {
            place?: string;
            select?: string;
            open?: boolean;
            resourceKey?: string;
            copy?: string;
          }
        | undefined)
    : undefined) ?? {};
  const [options, setOptions] = useState<Options>();
  const [open, setOpen] = useState(Boolean(opened));
  useEffect(() => {
    let active = true;
    client.executeResource({ resourceId: "run-options" }).then(
      (value) => {
        if (active) setOptions(value as Options);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [client]);
  // The overview offers only what a pushed project needs: its CI.
  // Reading a resource's documentation and selector needs no way to run it.
  const reading =
    place === "resource" && resourceKey ? (
      <>
        <Button
          variant="secondary"
          onClick={() =>
            client.navigate(`/docs/${resourceKey.replaceAll("/", "~")}`)
          }
        >
          <Glyph name="external" />
          Open in Docs
        </Button>
        <Button
          variant="secondary"
          onClick={() => copyText(copy ?? "", "Selector")}
        >
          <Glyph name="copy" />
          Copy selector
        </Button>
      </>
    ) : null;
  const wrapped = (content: ReactNode) =>
    reading || content ? (
      <>
        <Styles />
        <div className="dbtx-controls">
          {reading}
          {content}
        </div>
      </>
    ) : null;
  if (!options) return wrapped(null);
  const push = options.method === "push";
  const label = LABELS[place ?? ""];
  // dbt builds nothing for an exposure or a metric, so there is no run.
  if (label && (push || !select)) return wrapped(null);
  if (place === "overview" && !push) return null;
  if (place === "jobs" && options.method !== "cloud") return null;
  if (place === "runs" && options.method !== "local") return null;
  return wrapped(
    <>
      <Button
        variant={push ? "secondary" : "default"}
        onClick={() => setOpen(true)}
      >
        {place === "resource" || place === "test" || place === "runs" ? (
          <Glyph name="play" />
        ) : null}
        {push
          ? "CI setup"
          : (label ?? (options.method === "cloud" ? "Run a job" : "Run dbt"))}
      </Button>
      {open && push ? <CiSetup onClose={() => setOpen(false)} /> : null}
      {open && !push ? (
        <RunDialog
          client={client}
          options={options}
          selection={select}
          initial={place === "test" ? "test" : "build"}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>,
  );
}
