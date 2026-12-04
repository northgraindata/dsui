/* Saves one artifact as the file dbt wrote. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { saveFile } from "@northgraindata/dsui-adapter-sdk/components/ui/files";
import { Button, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";

export default function DownloadButton({ client, node }: ComponentProps) {
  const name =
    node.kind === "custom"
      ? (node.props.props as { name?: string } | undefined)?.name
      : undefined;
  const [busy, setBusy] = useState(false);
  return (
    <Button
      disabled={busy || !name}
      aria-busy={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await client.executeAction({
            actionId: "download-artifact",
            input: { name },
          });
          if (result.status !== "success")
            throw new Error(result.message ?? "Download failed");
          saveFile(result.data);
        } catch (cause) {
          notify.error("Download failed", {
            description: cause instanceof Error ? cause.message : undefined,
          });
        }
        setBusy(false);
      }}
    >
      Download
    </Button>
  );
}
