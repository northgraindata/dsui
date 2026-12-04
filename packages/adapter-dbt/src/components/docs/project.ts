/* The documentation indexed for reading: lookups, lineage and service logos. */
import type { DocResource, Docs } from "../../docs/model";
import { brandLogos } from "./brands.generated";

export type DocsIndex = ReturnType<typeof indexDocs>;

export function indexDocs(docs: Docs) {
  const byKey = new Map(docs.resources.map((item) => [item.key, item]));
  const downstream = new Map<string, string[]>();
  for (const item of docs.resources)
    for (const dep of item.deps) {
      const known = downstream.get(dep);
      if (known) known.push(item.key);
      else downstream.set(dep, [item.key]);
    }
  /** Everything above a resource. */
  const ancestors = (key: string) => {
    const found = new Set<string>();
    const waiting = [key];
    for (let next = waiting.pop(); next; next = waiting.pop())
      for (const dep of byKey.get(next)?.deps ?? [])
        if (!found.has(dep)) {
          found.add(dep);
          waiting.push(dep);
        }
    return found;
  };
  const known = (name: string | undefined) =>
    name && brandLogos[name] ? name : undefined;
  /*
   * The service behind a resource, only where its own data says so: a source's
   * name, a model whose parents are all sources of one name, or the address an
   * exposure opens at. Model names are never read.
   */
  const brandOf = (item: DocResource): string | undefined => {
    if (item.type === "source") return known(item.name.split(".")[0]);
    if (item.type === "model") {
      const parents = new Set(
        item.deps.map((key) => {
          const parent = byKey.get(key);
          return parent?.type === "source" ? parent.name.split(".")[0] : "";
        }),
      );
      return parents.size === 1 ? known([...parents][0]) : undefined;
    }
    const address = item.exposure?.url;
    if (!address || !URL.canParse(address)) return undefined;
    return new URL(address).hostname
      .split(".")
      .find((part) => brandLogos[part]);
  };
  /** A group of resources has a logo only when they all share one service. */
  const brandOfAll = (items: readonly DocResource[]) => {
    const found = new Set(items.map(brandOf));
    return found.size === 1 ? [...found][0] : undefined;
  };
  const ofType = (type: DocResource["type"]) =>
    docs.resources.filter((item) => item.type === type);
  return {
    ...docs,
    byKey,
    downstream,
    ancestors,
    brandOf,
    brandOfAll,
    ofType,
    folders: [...new Set(docs.resources.map((item) => item.folder))].sort(),
  };
}

/** A folder's slash would end the address's segment, so it travels as "~". */
export const docsPath = (id: string) =>
  id ? `/docs/${id.replaceAll("/", "~")}` : "/docs";
