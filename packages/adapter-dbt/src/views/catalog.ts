/* Everything in the project, as the catalog's list and lineage read it. */
import { causeOf, isBroken } from "../data.js";
import type { View } from "./index.js";
import { serviceOf } from "./resource.js";
import { RESULT_STATE, resourceState, strip } from "./states.js";

const STRIP = 14;

export function catalogView(view: View, method: "cloud" | "local" | "push") {
  return {
    method,
    resources: view.resources.map((item) => {
      const [label, tone] = resourceState(item, view.latest, view.fresh);
      const found = view.latest.get(item.key);
      const check = view.fresh.get(item.key);
      const tests = view.testsOf(item.key);
      const counted = (...statuses: string[]) =>
        tests.filter((test) =>
          statuses.includes(view.latest.get(test.key)?.result.status ?? ""),
        ).length;
      return {
        key: item.key,
        name: item.name,
        type: item.type,
        group: item.group,
        materialized: item.materialized,
        description: item.description,
        tags: item.tags,
        path: item.path,
        deps: item.deps,
        brand: serviceOf(view, item),
        state: { label, tone: tone },
        last: found
          ? {
              status: found.result.status,
              startedAt: found.run.startedAt,
              seconds: found.result.seconds,
              cause: isBroken(found.result)
                ? causeOf(found.result.message)
                : "",
            }
          : undefined,
        freshness: check
          ? { status: check.status, loadedAt: check.loadedAt }
          : undefined,
        tests: {
          total: tests.length,
          pass: counted("pass"),
          fail: counted("fail", "error"),
          warn: counted("warn"),
          skipped: counted("skipped"),
        },
        strip: strip(view.history(item.key, STRIP)),
      };
    }),
  };
}

export type CatalogView = ReturnType<typeof catalogView>;
export type CatalogResource = CatalogView["resources"][number];
