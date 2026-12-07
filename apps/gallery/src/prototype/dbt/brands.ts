/*
 * The service behind a resource, only where its own data says so: a source's
 * name, a model whose parents are all sources of one name, or the address an
 * exposure opens at. Model names are never read, so no naming convention is
 * assumed.
 */
import { exposureDetails } from "./docs-data";
import { type Resource, resourceByKey } from "./project";

const services = new Set([
  "hex",
  "hubspot",
  "looker",
  "salesforce",
  "segment",
  "shopify",
  "stripe",
  "tableau",
]);

const known = (name: string | undefined) =>
  name && services.has(name) ? name : undefined;

export function brandOf(item: Resource): string | undefined {
  if (item.type === "source") return known(item.name.split(".")[0]);
  if (item.type === "model") {
    const parents = item.deps.map((key) => resourceByKey.get(key));
    const names = new Set(
      parents.map((parent) =>
        parent?.type === "source" ? parent.name.split(".")[0] : "",
      ),
    );
    return names.size === 1 ? known([...names][0]) : undefined;
  }
  const url = item.type === "exposure" && exposureDetails[item.name]?.url;
  if (!url) return undefined;
  return new URL(url).hostname.split(".").find((part) => services.has(part));
}

/** A group of resources has a logo only when they all share one service. */
export function brandOfAll(keys: readonly string[]): string | undefined {
  const found = new Set(
    keys.map((key) => {
      const item = resourceByKey.get(key);
      return item ? brandOf(item) : undefined;
    }),
  );
  return found.size === 1 ? [...found][0] : undefined;
}
