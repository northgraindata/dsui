import type { PluginStorage } from "@northgraindata/dsui-plugin-sdk";
import { database } from "./database.js";

/**
 * Task guides for the AI chat. They speak in DSUI's own tools, so an agent
 * never needs the Dex command line, and nothing here changes dbt files or the
 * warehouse.
 */
export const dexSkills = [
  {
    id: "explore",
    title: "Explore a Dex project",
    description:
      "Understand a project's tables, metrics and diagram from Dex's last results.",
    instructions: `# Explore a Dex project

1. Query the \`projects\` resource of the \`dex\` plugin and pick the project the user means.
2. Query \`overview\` to see each project's latest result and whether a check is running.
3. Query \`view\` with \`view\` set to \`inventory\` (tables), \`semantic\` (metrics) or \`diagram\` (Mermaid ER diagram) for the details.
4. If the result is old or missing, run the \`refresh\` action for that view and query \`view\` again. State when the data is from.

Dex reads the warehouse and never writes to it. Say when a view has no data yet instead of guessing.`,
  },
  {
    id: "maintain",
    title: "Check and diagnose a Dex project",
    description:
      "Run a check, read what drifted or broke, and explain it with evidence.",
    instructions: `# Check and diagnose a Dex project

1. Run the \`run-check\` action of the \`dex\` plugin for the project. It returns a run id.
2. Query the \`run\` resource with that project and run id until its status is no longer \`queued\` or \`running\`.
3. Read the findings. Group them by source (verify or drift) and axis (schema, volume, grain, semantic). Lead with the highest severity.
4. Name each finding by its identifier and column, and quote its detail. Do not call something fixed or the cause certain unless the data shows it.
5. If steps failed or something was not checked, say so before drawing conclusions.
6. Suggest concrete next checks. The check itself is read-only; use \`run-check\` again after the user changes something.`,
  },
  {
    id: "transform",
    title: "Review Dex's proposed changes",
    description:
      "Explain the transform plans Dex has proposed, without applying them.",
    instructions: `# Review Dex's proposed changes

1. Query \`view\` with \`view\` set to \`plans\` for the project to list the proposed dbt changes.
2. Explain each plan: its intent, the files it touches and whether it is pending or applied.
3. DSUI cannot apply a plan. Do not claim a change was made. Tell the user that applying a plan is done with Dex itself, and that it asks for confirmation first.
4. Relate a plan to the findings from the latest run when they match, citing the identifiers.`,
  },
] as const;

const KEY = "agent-skills";

function settings(storage: PluginStorage) {
  return database(storage);
}

/** Off until someone turns it on: the AI chat gets nothing by default. */
export function skillsEnabled(storage: PluginStorage): boolean {
  const row = settings(storage)
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(KEY) as { value?: string } | undefined;
  return row?.value === "on";
}

export function setSkillsEnabled(storage: PluginStorage, enabled: boolean) {
  settings(storage)
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(KEY, enabled ? "on" : "off");
}
