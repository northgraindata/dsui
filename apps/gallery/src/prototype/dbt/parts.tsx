import { notify } from "@northgraindata/dsui-ui";
import type { ComponentProps, CSSProperties } from "react";
import { Art, type ArtName } from "../shared/art";
import { Glyph, type GlyphName } from "../shared/glyphs";
import { KindMark, kindLabel } from "../shared/kind";
import { Strip } from "../shared/strip";
import { stampSeconds } from "../shared/time";
import { Header as PageHeader } from "../shared/ui";
import { brandOf } from "./brands";
import { type Resource, type ResourceType, testsOf } from "./project";
import { freshnessByKey, historyOf, latest } from "./runs";
import {
  freshnessStates,
  type RunStatus,
  resultState,
  runStates,
} from "./states";

export function Header({
  art,
  ...props
}: Omit<ComponentProps<typeof PageHeader>, "art"> & { art: ArtName }) {
  return <PageHeader {...props} art={<Art name={art} size={52} />} />;
}

export const resourcePath = (key: string) => `/catalog/${key}`;
export const testPath = (key: string) => `/tests/${key}`;
export const nodePath = (key: string) =>
  key.startsWith("test.") ? testPath(key) : resourcePath(key);
export const runPath = (id: string) => `/runs/${id}`;

/** Says it copied only once the clipboard has taken the text. */
export const copy = (text: string, what: string) => {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success(`${what} copied`, { description: text }),
    () =>
      notify.error(`Could not copy the ${what.toLowerCase()}`, {
        description: "The browser did not allow access to the clipboard.",
      }),
  );
};

export const types: Record<
  ResourceType,
  [label: string, plural: string, color: string, glyph: GlyphName]
> = {
  source: ["Source", "Sources", "#4fc18c", "plug"],
  seed: ["Seed", "Seeds", "#c9a45c", "folder"],
  model: ["Model", "Models", "#4d8dff", "sql"],
  snapshot: ["Snapshot", "Snapshots", "#a87ff0", "history"],
  exposure: ["Exposure", "Exposures", "#f08a5d", "external"],
  semantic_model: ["Semantic model", "Semantic models", "#5fd0d6", "folder"],
  metric: ["Metric", "Metrics", "#f07ab8", "bolt"],
};

/**
 * A resource's type, with the logo of the service behind it in the corner: the
 * type stays the first thing read.
 */
export function TypeMark({
  type,
  size = 16,
  brand,
}: {
  type: ResourceType;
  size?: number;
  brand?: string;
}) {
  const [label, , color, glyph] = types[type];
  const name = brand ? `${label}, ${kindLabel(brand)}` : label;
  return (
    <span
      className="db-mark"
      style={{ "--type": color, width: size, height: size } as CSSProperties}
      data-branded={Boolean(brand)}
      role="img"
      aria-label={name}
      title={name}
    >
      <Glyph name={glyph} size={size - 4} />
      {brand ? (
        <span className="db-brand" aria-hidden="true">
          <KindMark kind={brand} size={Math.max(9, Math.round(size * 0.46))} />
        </span>
      ) : null}
    </span>
  );
}

/** The mark of one resource. */
export function ResourceMark({
  item,
  size,
}: {
  item: Resource;
  size?: number;
}) {
  return <TypeMark type={item.type} size={size} brand={brandOf(item)} />;
}

/** What a resource's last run, or a source's last freshness check, says. */
export function stateOf(item: Resource): [label: string, tone: string] {
  if (item.type === "source") {
    const check = freshnessByKey.get(item.key);
    return check
      ? [...freshnessStates[check.status]]
      : ["Freshness not checked", "none"];
  }
  if (["exposure", "semantic_model", "metric"].includes(item.type))
    return ["Not run by dbt", "none"];
  if (item.materialized === "ephemeral")
    return ["Ephemeral, never run", "none"];
  const found = latest.get(item.key);
  return found
    ? [...resultState(found.result.status)]
    : ["No result yet", "none"];
}

export const testResults = (resource: string) => {
  const counts = { pass: 0, fail: 0, warn: 0, other: 0, skipped: 0 };
  for (const test of testsOf(resource)) {
    const status = latest.get(test.key)?.result.status;
    if (status === "pass") counts.pass += 1;
    else if (status === "fail" || status === "error") counts.fail += 1;
    else if (status === "warn") counts.warn += 1;
    else counts.other += 1;
    if (status === "skipped") counts.skipped += 1;
  }
  return { ...counts, total: testsOf(resource).length };
};

export function TestCount({ resource }: { resource: string }) {
  const found = testResults(resource);
  if (!found.total) return <span className="ax-muted">No tests</span>;
  const [tone, text] = found.fail
    ? ["failed", `${found.fail} failed`]
    : found.warn
      ? ["up_for_retry", `${found.warn} warn`]
      : found.other
        ? [
            "skipped",
            `${found.other} ${found.skipped === found.other ? "skipped" : "not run"}`,
          ]
        : ["success", `${found.pass} passed`];
  return (
    <span
      className="db-tests"
      data-state={tone}
      title={`${found.pass} of ${found.total} passed`}
    >
      <Glyph name={tone === "success" ? "check" : "alert"} size={12} />
      {text}
    </span>
  );
}

export function RunPill({ status }: { status: RunStatus }) {
  const [label, tone] = runStates[status];
  return (
    <span className="ax-pill" data-state={tone}>
      <i className="ax-dot" data-state={tone} aria-hidden="true" />
      {label}
    </span>
  );
}

export function Pill({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="ax-pill" data-state={tone}>
      <i className="ax-dot" data-state={tone} aria-hidden="true" />
      {label}
    </span>
  );
}

export function NodeStrip({ node }: { node: string }) {
  const found = historyOf(node, 14).reverse();
  const failed = found.filter(
    ({ result }) => result.status === "error" || result.status === "fail",
  ).length;
  const last = found.at(-1);
  return (
    <Strip
      empty="No results"
      summary={
        last
          ? `Last ${found.length} results: ${failed} failed. Latest ${resultState(last.result.status)[0].toLowerCase()}`
          : "No results"
      }
      marks={found.map(({ run, result }) => ({
        id: run.id,
        tone: resultState(result.status)[1],
        tip: (
          <>
            <strong>{resultState(result.status)[0]}</strong>
            <span>{stampSeconds(run.started)}</span>
            <span>{result.seconds.toFixed(1)}s</span>
          </>
        ),
      }))}
    />
  );
}
