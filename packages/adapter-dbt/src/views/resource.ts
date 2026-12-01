/* Everything one resource's page shows, read once. */
import type { Resource, ResourceType } from "../project.js";
import { reachOf, resourceOf } from "./details.js";
import type { View } from "./index.js";
import {
  RESULT_STATE,
  resourceState,
  strip,
  type Tone,
  TYPE_NAME,
} from "./states.js";

const STRIP = 14;
const HISTORY = 30;

export interface Mark {
  key: string;
  name: string;
  type: ResourceType;
  /** The service the resource's own data names, if any. */
  brand?: string;
}

/**
 * A source's name, or the one source name all of a model's parents share, says
 * which service it comes from. Model names are never read.
 */
export function serviceOf(view: View, item: Resource): string | undefined {
  if (item.type === "source") return item.name.split(".")[0];
  if (item.type !== "model") return undefined;
  const parents = new Set(
    item.deps.map((key) => {
      const parent = view.byKey.get(key);
      return parent?.type === "source" ? parent.name.split(".")[0] : "";
    }),
  );
  return parents.size === 1 ? [...parents][0] || undefined : undefined;
}

const markOf = (view: View, item: Resource): Mark => ({
  key: item.key,
  name: item.name,
  type: item.type,
  brand: serviceOf(view, item),
});

function testState(view: View, key: string): [string, Tone] {
  const found = view.latest.get(key);
  return found ? RESULT_STATE[found.result.status] : ["Not run", "muted"];
}

export function resourceView(view: View, key: string) {
  const item = resourceOf(view, key);
  const [label, tone] = resourceState(item, view.latest, view.fresh);
  const found = view.latest.get(key);
  const check = view.fresh.get(key);
  const above = reachOf(view, key, "up");
  const below = reachOf(view, key, "down");
  const marks = (keys: Iterable<string>) =>
    [...keys].flatMap((other) => {
      const resource = view.byKey.get(other);
      return resource ? [markOf(view, resource)] : [];
    });
  const blocker =
    found?.result.status === "skipped"
      ? [...above].find(
          (other) => view.latest.get(other)?.result.status === "error",
        )
      : undefined;
  const history = view.history(key, HISTORY).map(({ run, result }) => ({
    runId: run.id,
    startedAt: run.startedAt,
    label: RESULT_STATE[result.status][0],
    tone: RESULT_STATE[result.status][1],
    seconds: result.seconds,
    rows: result.rows,
  }));
  const tests = view.testsOf(key).map((test) => {
    const [stateLabel, stateTone] = testState(view, test.key);
    return {
      key: test.key,
      name: test.name,
      kind: test.kind,
      column: test.column,
      label: stateLabel,
      tone: stateTone,
      status: view.latest.get(test.key)?.result.status,
    };
  });
  return {
    ...markOf(view, item),
    typeName: TYPE_NAME[item.type],
    folder: item.group,
    description: item.description,
    materialized: item.materialized,
    relation: item.relation.replace(/["`]/g, ""),
    path: item.path,
    owner: item.owner,
    tags: item.tags,
    adapterType: view.project?.adapterType ?? "",
    state: { label, tone: tone },
    runnable: ["model", "seed", "snapshot"].includes(item.type),
    columns: item.columns,
    sql: item.sql,
    compiledSql: item.compiledSql,
    tests,
    last: found
      ? {
          runId: found.run.id,
          startedAt: found.run.startedAt,
          status: found.result.status,
          message: found.result.message,
          rows: found.result.rows,
        }
      : undefined,
    freshness: check
      ? {
          loadedAt: check.loadedAt,
          warnHours: check.warnHours,
          errorHours: check.errorHours,
        }
      : undefined,
    blocker: blocker ? marks([blocker])[0] : undefined,
    directDownstream: view.resources.filter((other) => other.deps.includes(key))
      .length,
    totalDownstream: below.size,
    exposures: marks(
      [...below].filter((other) => view.byKey.get(other)?.type === "exposure"),
    ),
    parents: marks(item.deps),
    history,
    strip: strip(view.history(key, STRIP)),
  };
}

export type ResourceView = ReturnType<typeof resourceView>;
