import { z } from "zod";
import { dexMark, dsuiMark } from "./banner-art";
import type { Client } from "./client";
import { useResource } from "./client";
import { ui } from "./host-ui";
import { React } from "./react";

const DOCS = "https://docs.exmergo.com/dex/installation";
const statusSchema = z.object({
  enabled: z.boolean(),
  chat: z.enum(["available", "missing"]),
});

export function SkillsBanner({
  client,
  side = "right",
}: {
  client: Client;
  /** Which edge the picture sits on. */
  side?: "left" | "right";
}) {
  const { Button, notify } = ui;
  const status = useResource(client, "skills-status", undefined, statusSchema);
  const [saving, setSaving] = React.useState(false);
  const data = status.data;
  if (!data) return null;

  const change = async (enabled: boolean) => {
    setSaving(true);
    try {
      const result = await client.executeAction({
        actionId: "set-skills",
        input: { enabled },
      });
      if (result.status !== "success")
        throw new Error(result.message ?? "Could not change Dex skills");
      status.reload();
    } catch (cause) {
      notify.error(
        cause instanceof Error ? cause.message : "Could not change Dex skills",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="dx-banner"
      data-side={side}
      aria-label="Dex skills for the AI chat"
    >
      <div>
        <h2>Dex skills in the AI chat</h2>
        <p>
          {data.chat === "missing"
            ? "Explore, check and review teach an AI agent to work with your Dex projects. Turn on the AI chat plugin to use them in DSUI."
            : "With these on, the AI chat can run checks, read drift and explain proposed changes for your Dex projects. It never applies a change."}
        </p>
      </div>
      <div className="dx-banner-art" aria-hidden="true">
        <img src={dexMark} alt="" />
        <span>×</span>
        <img src={dsuiMark} alt="" />
      </div>
      {data.chat === "missing" ? (
        <Button
          variant="secondary"
          onClick={() => window.open(DOCS, "_blank", "noopener,noreferrer")}
        >
          How to enable
        </Button>
      ) : (
        <label className="dx-switch">
          <span>{data.enabled ? "On" : "Off"}</span>
          <input
            type="checkbox"
            role="switch"
            aria-checked={data.enabled}
            aria-label="Dex skills in the AI chat"
            checked={data.enabled}
            disabled={saving}
            onChange={(event) => void change(event.target.checked)}
          />
        </label>
      )}
    </section>
  );
}
