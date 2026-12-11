/*
 * `INFORMATION_SCHEMA` queries. BigQuery bills each at least 10 MB, so they
 * run only for the page that asks and their answers are kept.
 */
import type { BigQueryContext } from "./context.js";
import { records } from "./values.js";

const TTL_MS = 10 * 60_000;

type Record_ = Record<string, unknown>;

export function ask(
  ctx: BigQueryContext,
  sql: string,
  params?: Record<string, string>,
): Promise<Record_[]> {
  const key = JSON.stringify([sql, params]);
  const kept = ctx.cache.get(key);
  if (kept && Date.now() - kept.at < TTL_MS)
    return kept.value as Promise<Record_[]>;
  const value = (async () => {
    let response = await ctx.client.query(sql, 10_000, undefined, params);
    while (!response.jobComplete && response.jobReference)
      response = await ctx.client.results(response.jobReference.jobId, 10_000);
    return records(response.schema?.fields ?? [], response.rows ?? []);
  })();
  ctx.cache.set(key, { at: Date.now(), value });
  value.catch(() => ctx.cache.delete(key));
  return value;
}

/** A view of the region, such as `JOBS_BY_PROJECT`. */
export const regional = (ctx: BigQueryContext, view: string) =>
  `\`${ctx.config.projectId}\`.\`region-${ctx.config.location.toLowerCase()}\`.INFORMATION_SCHEMA.${view}`;

/** A view of one dataset, whose ID goes into the statement as a name. */
export function ofDataset(ctx: BigQueryContext, dataset: string, view: string) {
  if (!/^\w+$/.test(dataset)) throw new Error("Not a dataset ID.");
  return `\`${ctx.config.projectId}.${dataset}\`.INFORMATION_SCHEMA.${view}`;
}
