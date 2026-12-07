/* A loaded project with the lookups every page needs. */
import {
  historyOf,
  type Latest,
  latestResults,
  type ProjectData,
} from "../data.js";
import type { DataTest, Freshness, Resource } from "../project.js";
import { resourceSelector } from "./selector.js";

export interface View extends ProjectData {
  resources: readonly Resource[];
  tests: readonly DataTest[];
  byKey: ReadonlyMap<string, Resource>;
  testByKey: ReadonlyMap<string, DataTest>;
  testsOf: (resource: string) => readonly DataTest[];
  latest: ReadonlyMap<string, Latest>;
  fresh: ReadonlyMap<string, Freshness>;
  history: (node: string, most?: number) => Latest[];
  name: (node: string) => string;
  /** The keys a dbt selection picks, or undefined when it selects nothing. */
  select: (query: string) => Set<string> | undefined;
}

export function viewOf(data: ProjectData): View {
  const resources = data.project?.resources ?? [];
  const tests = data.project?.tests ?? [];
  const byKey = new Map(resources.map((item) => [item.key, item]));
  const testByKey = new Map(tests.map((item) => [item.key, item]));
  const owned = new Map<string, DataTest[]>();
  for (const test of tests)
    owned.set(test.resource, [...(owned.get(test.resource) ?? []), test]);
  const selector = resourceSelector(resources);
  return {
    ...data,
    resources,
    tests,
    byKey,
    testByKey,
    testsOf: (resource) => owned.get(resource) ?? [],
    latest: latestResults(data.runs),
    fresh: new Map(data.freshness.map((item) => [item.source, item])),
    history: (node, most) => historyOf(data.runs, node, most),
    name: (node) =>
      byKey.get(node)?.name ??
      testByKey.get(node)?.name ??
      node.split(".").at(-1) ??
      node,
    select: selector.select,
  };
}
