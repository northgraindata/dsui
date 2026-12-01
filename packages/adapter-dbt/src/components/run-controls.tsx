/* What can be done with one run: cancel it, retry its failures, run it again. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { useData } from "@northgraindata/dsui-adapter-sdk/components/ui/use-data";
import { Button, ConfirmDialog } from "@northgraindata/dsui-ui";
import { useMemo, useState } from "react";
import type { RunControl } from "../views/controls.js";
import { Glyph } from "./docs/marks.js";
import { startRun } from "./start-run.js";
import { Styles } from "./styles.js";

export default function RunControls({ client, node }: ComponentProps) {
  const id =
    node.kind === "custom"
      ? ((node.props.props as { runId?: string } | undefined)?.runId ?? "")
      : "";
  const source = useMemo(
    () => ({
      kind: "resource-binding" as const,
      resourceId: "run-controls",
      input: { id },
      refresh: { kind: "poll" as const, intervalMs: 10_000 },
    }),
    [id],
  );
  const { data } = useData<{ controls: RunControl[] }>(client, source);
  const [asking, setAsking] = useState<RunControl>();
  if (!data?.controls.length) return null;
  return (
    <>
      <Styles />
      <div className="dbtx-controls">
        {data.controls.map((control) => (
          <Button
            key={control.label}
            variant={control.primary ? "default" : "secondary"}
            onClick={() => setAsking(control)}
          >
            <Glyph
              name={
                control.label === "Retry from failure"
                  ? "retry"
                  : control.actionId === "cancel-run"
                    ? "stop"
                    : "play"
              }
            />
            {control.label}
          </Button>
        ))}
      </div>
      {asking ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? undefined : setAsking(undefined))}
          title={asking.title}
          description={asking.description}
          confirmLabel={asking.label}
          cancelLabel={asking.actionId === "cancel-run" ? "Keep it" : "Cancel"}
          tone={asking.actionId === "cancel-run" ? "danger" : "default"}
          onConfirm={async () => startRun(client, asking)}
        />
      ) : null}
    </>
  );
}
