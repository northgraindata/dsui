import { z } from "zod";
import {
  type OutputCommand,
  outputCommandSchema,
  type RunSummary,
} from "../contract";
import type { Client } from "./client";
import { CommandPicker } from "./command-picker";
import { isActive } from "./format";
import { ui } from "./host-ui";
import { React } from "./react";

const queuedSchema = z.object({ runId: z.string() });

export function RunButton({
  client,
  projectId,
  latest,
  started,
  size = "default",
}: {
  client: Client;
  projectId: string;
  latest: RunSummary | null;
  started: (runId: string) => void;
  size?: "default" | "small";
}) {
  const { Button, Modal, notify } = ui;
  const [choosing, setChoosing] = React.useState(false);
  const [commands, setCommands] = React.useState<OutputCommand[]>([
    ...outputCommandSchema.options,
  ]);
  const [starting, setStarting] = React.useState(false);
  const [waitingFor, setWaitingFor] = React.useState<{
    previousId: string | undefined;
  }>();
  const waiting =
    waitingFor !== undefined && waitingFor.previousId === latest?.id;
  const running = isActive(latest);

  React.useEffect(() => {
    if (!waiting && waitingFor) setWaitingFor(undefined);
  }, [waiting, waitingFor]);

  let label = "Run now";
  if (starting) label = "Starting…";
  else if (waiting || latest?.status === "queued") label = "Queued…";
  else if (running) label = "Running…";

  const busy = starting || waiting || running;
  const start = async (selected?: OutputCommand[]) => {
    setStarting(true);
    try {
      const result = await client.executeAction({
        actionId: "run-check",
        input: { projectId, ...(selected && { commands: selected }) },
      });
      if (result.status !== "success")
        throw new Error(result.message ?? "Could not start the check");
      const { runId } = queuedSchema.parse(result.data);
      setWaitingFor({ previousId: latest?.id });
      setChoosing(false);
      started(runId);
    } catch (cause) {
      notify.error(
        cause instanceof Error ? cause.message : "Could not start the check",
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="dx-two">
      <Button size={size} disabled={busy} onClick={() => void start()}>
        {label}
      </Button>
      <Button
        size={size}
        variant="secondary"
        disabled={busy}
        onClick={() => setChoosing(true)}
      >
        Choose commands
      </Button>
      <Modal
        open={choosing}
        onOpenChange={setChoosing}
        title="Choose commands"
        description="Selected commands run in the same order as a full check."
      >
        <form
          className="dx-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && commands.length > 0) void start(commands);
          }}
        >
          <CommandPicker
            commands={commands}
            disabled={busy}
            change={setCommands}
          />
          <footer>
            <Button
              type="button"
              variant="secondary"
              disabled={starting}
              onClick={() => setChoosing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || commands.length === 0}>
              {starting ? "Starting…" : "Run selected"}
            </Button>
          </footer>
        </form>
      </Modal>
    </div>
  );
}
