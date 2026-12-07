/* The files behind everything else: what is there, how old, and what is not. */
import type { HeaderFact } from "@northgraindata/dsui-adapter-sdk";
import type { ArtifactName, ArtifactRead } from "../artifacts.js";
import { artifactNames } from "../artifacts.js";
import type { View } from "./index.js";
import { plural } from "./states.js";

interface About {
  /** What DSUI shows from it. */
  gives: string;
  /** The dbt command that writes it. */
  command: string;
}

const ABOUT: Record<ArtifactName, About> = {
  "manifest.json": {
    gives: "Catalog, lineage, SQL, tests and documentation",
    command: "dbt build, or any command that parses the project",
  },
  "run_results.json": {
    gives: "Each node's status, duration, thread and error",
    command: "dbt build, run or test",
  },
  "catalog.json": {
    gives: "Column types, row counts and table sizes",
    command: "dbt docs generate",
  },
  "sources.json": {
    gives: "Source freshness",
    command: "dbt source freshness",
  },
  "freshness.json": {
    gives: "Source freshness under an older name",
    command: "dbt source freshness",
  },
  "semantic_manifest.json": {
    gives: "Semantic models and metrics",
    command: "dbt parse",
  },
  "graph_summary.json": { gives: "Graph summary", command: "dbt compile" },
  "osi_document.json": {
    gives: "Open Semantic Interchange document",
    command: "dbt parse",
  },
};

/** dbt writes these two names for the same thing; only one is listed. */
const LISTED = artifactNames.filter((name) => name !== "freshness.json");

const STATE = {
  current: ["Current", "healthy"],
  behind: ["Older than the manifest", "warning"],
  missing: ["Not found", "muted"],
} as const;

type State = keyof typeof STATE;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const generatedOf = (artifact: ArtifactRead | undefined) => {
  const at = record(artifact?.data?.metadata).generated_at;
  return typeof at === "string" ? at : "";
};

/** `.../manifest/v12.json` is v12. */
const versionOf = (artifact: ArtifactRead) =>
  /\/(v\d+)\.json$/.exec(artifact.schemaVersion ?? "")?.[1] ?? "";

const size = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(0)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** An artifact as read, with how large its file is. */
export type ReadArtifact = ArtifactRead & { bytes: number; origin: string };

function stateOf(
  name: ArtifactName,
  artifact: ReadArtifact | undefined,
  manifest: ReadArtifact | undefined,
): State {
  if (!artifact?.present) return "missing";
  // Only the catalog goes stale in a way that shows: newer columns lose types.
  const behind =
    name === "catalog.json" &&
    generatedOf(artifact) &&
    generatedOf(artifact) < generatedOf(manifest);
  return behind ? "behind" : "current";
}

export function artifactRows(files: readonly ReadArtifact[]) {
  const byName = new Map(files.map((file) => [file.name, file]));
  const manifest = byName.get("manifest.json");
  return LISTED.map((name) => {
    const file = byName.get(name);
    const state = stateOf(name, file, manifest);
    const [statusLabel, statusTone] = STATE[state];
    const missing = state === "missing";
    return {
      name,
      gives: missing
        ? `Without it: no ${ABOUT[name].gives.charAt(0).toLowerCase()}${ABOUT[name].gives.slice(1)}`
        : ABOUT[name].gives,
      generatedAt: missing ? "" : generatedOf(file),
      origin: missing ? "Not found" : (file?.origin ?? ""),
      statusLabel,
      statusTone,
      note:
        state === "current"
          ? file && versionOf(file)
            ? `Schema ${versionOf(file)}`
            : ""
          : `Written by ${ABOUT[name].command}`,
      size: missing ? "" : size(file?.bytes ?? 0),
      // A missing file has no page to open.
      path: missing ? "" : `/artifacts/${name}`,
      downloadable: !missing,
      problem: file?.warning ?? "",
      blank: "" as const,
    };
  });
}

export function artifactHeader(
  files: readonly ReadArtifact[],
  name: ArtifactName,
) {
  const row = artifactRows(files).find((item) => item.name === name);
  const file = files.find((item) => item.name === name);
  if (!(row && file?.present))
    throw new Error(`${name} is not there. ${ABOUT[name].command} writes it.`);
  const facts: HeaderFact[] = [
    { kind: "state", label: row.statusLabel, tone: row.statusTone },
  ];
  if (row.generatedAt)
    facts.push({ kind: "text", label: "Generated", at: row.generatedAt });
  if (versionOf(file))
    facts.push({ kind: "text", label: `Schema ${versionOf(file)}` });
  facts.push(
    { kind: "text", label: row.size },
    { kind: "text", label: row.origin },
  );
  return {
    name,
    description: file.warning
      ? `It cannot be read: ${file.warning}`
      : row.statusTone === "warning"
        ? `${ABOUT[name].gives}. It was generated before the current manifest, so newer columns may have no type. Run ${ABOUT[name].command}.`
        : ABOUT[name].gives,
    facts,
  };
}

/** The counts worth knowing before opening the file. */
export function artifactSummary(
  view: View,
  name: ArtifactName,
): Record<string, string> {
  const count = (type: string) =>
    String(view.resources.filter((item) => item.type === type).length);
  if (name === "manifest.json")
    return {
      Models: count("model"),
      Tests: String(view.tests.length),
      Sources: count("source"),
      Seeds: count("seed"),
      Snapshots: count("snapshot"),
      Exposures: count("exposure"),
    };
  if (name === "semantic_manifest.json")
    return {
      "Semantic models": count("semantic_model"),
      Metrics: count("metric"),
    };
  if (name === "run_results.json") {
    const results = view.runs.find((run) => run.detailed)?.results ?? [];
    return Object.fromEntries(
      [...new Set(results.map((result) => result.status))].map((status) => [
        status,
        String(results.filter((result) => result.status === status).length),
      ]),
    );
  }
  if (name === "sources.json")
    return { "Sources checked": String(view.freshness.length) };
  if (name === "catalog.json")
    return {
      "Tables and views": String(
        view.resources.filter(
          (item) =>
            ["model", "source", "seed", "snapshot"].includes(item.type) &&
            item.materialized !== "ephemeral",
        ).length,
      ),
    };
  return {};
}

const EXCERPT = 6_000;

/** The start of the file; a large one is read by downloading it. */
export function excerptOf(content: string): string {
  if (content.length <= EXCERPT) return content;
  const cut = content.slice(0, EXCERPT);
  return `${cut.slice(0, cut.lastIndexOf("\n"))}\n… ${plural(content.length - EXCERPT, "more character")}`;
}
