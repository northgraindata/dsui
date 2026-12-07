import type { ScanSummary } from "../contract";
import type { Client } from "./client";
import { isActive } from "./format";
import { ui } from "./host-ui";
import { React } from "./react";

/** Starts a scan and stays pressed while one is queued or running. */
export function ScanButton({
  client,
  projectId,
  latest,
  disabled,
  started,
  size,
}: {
  client: Client;
  projectId: string;
  latest: ScanSummary | null;
  disabled?: boolean;
  started: () => void;
  size?: "small";
}) {
  const { Button, notify } = ui;
  const [starting, setStarting] = React.useState(false);
  const busy = starting || isActive(latest);
  return (
    <Button
      size={size}
      disabled={busy || disabled}
      onClick={async (event: React.MouseEvent) => {
        event.stopPropagation();
        setStarting(true);
        try {
          const result = await client.executeAction({
            actionId: "scan",
            input: { projectId },
          });
          if (result.status !== "success")
            throw new Error(result.message ?? "Could not start the scan");
          started();
        } catch (cause) {
          notify.error(
            cause instanceof Error ? cause.message : "Could not start the scan",
          );
        } finally {
          setStarting(false);
        }
      }}
    >
      {busy ? "Scanning…" : "Scan now"}
    </Button>
  );
}
