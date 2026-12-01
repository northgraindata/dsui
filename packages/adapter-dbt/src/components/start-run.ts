/*
 * Starts a run and reports it without holding the person in a dialog. A local
 * run answers only once dbt has finished, so its result arrives later.
 */
import type { ComponentClient } from "@northgraindata/dsui-adapter-sdk";
import { notify } from "@northgraindata/dsui-ui";

export function startRun(
  client: ComponentClient,
  run: {
    actionId: "execute" | "trigger-job" | "retry-job" | "cancel-run";
    input: Record<string, unknown>;
    /** What was asked for, shown with each message. */
    line: string;
    started: string;
    /** Said once a local run has ended; dbt Cloud only accepts the request. */
    finished?: string;
  },
) {
  notify.success(run.started, { description: run.line });
  const failed = (message: string | undefined) =>
    notify.error("The run did not succeed", {
      description: message?.slice(0, 600),
    });
  client.executeAction({ actionId: run.actionId, input: run.input }).then(
    (result) => {
      if (result.status !== "success") failed(result.message);
      else if (run.finished)
        notify.success(run.finished, { description: run.line });
    },
    (cause: unknown) =>
      failed(cause instanceof Error ? cause.message : undefined),
  );
}
