/*
 * Selection by text, as dbt and Dagster both write it: a term, `field:value`,
 * `*` as a wildcard, and `+` before or after a term for everything upstream or
 * downstream. A number beside the plus limits how far, as in `2+orders`. Terms
 * joined by a space or `or` add up.
 */
export interface Selectable {
  key: string;
  name: string;
  deps: readonly string[];
}

export type Fields<T> = Partial<
  Record<string, (item: T, value: string) => boolean>
>;

const escaped = (text: string) => text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

export function createSelector<T extends Selectable>(
  items: readonly T[],
  fields: Fields<T>,
) {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const downstream = new Map<string, string[]>(
    items.map((item) => [item.key, []]),
  );
  for (const item of items)
    for (const dep of item.deps) downstream.get(dep)?.push(item.key);

  /** Everything reachable one way within `depth` steps, without the starts. */
  function reach(
    keys: readonly string[],
    direction: "up" | "down",
    depth = Number.POSITIVE_INFINITY,
  ): Set<string> {
    const found = new Set<string>();
    let edge = [...keys];
    for (let step = 0; step < depth && edge.length; step += 1) {
      const next: string[] = [];
      for (const key of edge) {
        const others =
          direction === "up"
            ? (byKey.get(key)?.deps ?? [])
            : (downstream.get(key) ?? []);
        for (const other of others)
          if (!found.has(other)) {
            found.add(other);
            next.push(other);
          }
      }
      edge = next;
    }
    for (const key of keys) found.delete(key);
    return found;
  }

  function matches(term: string): string[] {
    const colon = term.indexOf(":");
    const field = colon > 0 ? term.slice(0, colon) : "";
    const test = fields[field];
    const value = test ? term.slice(colon + 1).replaceAll('"', "") : term;
    // A bare word matches names that contain it.
    const pattern = value.includes("*")
      ? new RegExp(`^${value.split("*").map(escaped).join(".*")}$`)
      : undefined;
    return items
      .filter((item) => {
        if (test) return test(item, value);
        return pattern
          ? pattern.test(item.name.toLowerCase())
          : item.name.toLowerCase().includes(value);
      })
      .map((item) => item.key);
  }

  /** The selected keys, or `undefined` when nothing is being selected. */
  function select(query: string): Set<string> | undefined {
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((term) => term && term !== "or");
    if (!terms.length) return undefined;
    const found = new Set<string>();
    for (const term of terms) {
      const parts = term.match(/^(?:(\d*)\+)?(.*?)(?:\+(\d*))?$/);
      const [, up, base = "", down] = parts ?? [];
      if (!base) continue;
      const keys = matches(base);
      for (const key of keys) found.add(key);
      for (const [limit, direction] of [
        [up, "up"],
        [down, "down"],
      ] as const)
        if (limit !== undefined)
          for (const key of reach(
            keys,
            direction,
            limit ? Number(limit) : undefined,
          ))
            found.add(key);
    }
    return found;
  }

  return { select, reach, downstream, byKey };
}
