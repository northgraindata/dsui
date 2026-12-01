/* What the catalog's list and its lineage both read. */
import { TYPE_LABELS } from "../docs/shared";
import type { CatalogResource, CatalogView } from "../views/catalog";
import { resourceSelector } from "../views/selector";
import { brandLogos } from "./docs/brands.generated";
import { TypeMark } from "./docs/marks";
import type { GraphFilter } from "./proto/graph/canvas";

export type Go = (path: string) => void;

export const resourcePath = (key: string) =>
  `/catalog/${encodeURIComponent(key)}`;

export const typeName = (type: CatalogResource["type"]) => TYPE_LABELS[type][0];

export const logoOf = (brand: string | undefined) =>
  brand && brandLogos[brand] ? brand : undefined;

export function Mark({
  item,
  size,
}: {
  item: Pick<CatalogResource, "type" | "brand">;
  size?: number;
}) {
  return <TypeMark type={item.type} size={size} brand={logoOf(item.brand)} />;
}

/** The project indexed for selecting and for walking its lineage. */
export const indexOf = (data: CatalogView) => ({
  ...data,
  // `byKey`, `downstream`, `select` and `reach` come from the selector.
  ...resourceSelector(data.resources),
});

export type CatalogIndex = ReturnType<typeof indexOf>;

export const statusViews: Record<
  string,
  [label: string, test: (item: CatalogResource) => boolean]
> = {
  failed: ["Failed to build", (item) => item.last?.status === "error"],
  skipped: ["Skipped", (item) => item.last?.status === "skipped"],
  tests: ["With failing tests", (item) => item.tests.fail > 0],
  stale: [
    "Past freshness limit",
    (item) =>
      ["warn", "error", "runtime error"].includes(
        item.freshness?.status ?? "pass",
      ),
  ],
  untested: [
    "Without tests",
    (item) =>
      item.type === "model" &&
      item.materialized !== "ephemeral" &&
      !item.tests.total,
  ],
};

/** Lower is more urgent. A resource with nothing wrong sorts last. */
export const urgency = (item: CatalogResource) => {
  const found = Object.entries(statusViews)
    .filter(([view]) => view !== "untested")
    .findIndex(([, [, test]]) => test(item));
  return found < 0 ? Number.MAX_SAFE_INTEGER : found;
};

export const graphFiltersOf = (
  byKey: ReadonlyMap<string, CatalogResource>,
): GraphFilter[] => {
  const filter = (
    id: string,
    label: string,
    tone: string,
    short: (count: number) => string,
  ): GraphFilter => ({
    id,
    label,
    tone,
    short,
    test: (key) => {
      const item = byKey.get(key);
      return item ? (statusViews[id]?.[1](item) ?? false) : false;
    },
  });
  return [
    filter("failed", "Failed to build", "unavailable", () => "failed"),
    filter("tests", "Failing tests", "unavailable", (count) =>
      count === 1 ? "bad test" : "bad tests",
    ),
    filter("stale", "Stale sources", "warning", () => "stale"),
    filter("skipped", "Skipped", "skipped", () => "skipped"),
  ];
};

export const reference = (item: CatalogResource) => {
  if (item.type !== "source") return `{{ ref('${item.name}') }}`;
  const [source, ...table] = item.name.split(".");
  return `{{ source('${source}', '${table.join(".")}') }}`;
};

export const selectorName = (item: CatalogResource) =>
  item.type === "source" ? `source:${item.name}` : item.name;
