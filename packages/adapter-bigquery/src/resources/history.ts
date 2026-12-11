/* What job history says about one table, and about tables that fell behind. */
import {
  defineResource,
  type LineageData,
  type LineageNode,
  type SummaryData,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryContext } from "../context.js";
import { ask, ofDataset, regional } from "../schema.js";
import { bytes, count } from "../values.js";

const objectInput = z.object({
  dataset: z.string().min(1),
  table: z.string().min(1),
});

const WRITES = "error_result IS NULL AND statement_type != 'SELECT'";

const writes = (ctx: BigQueryContext, dataset: string, table: string) =>
  ask(
    ctx,
    `SELECT creation_time, user_email, statement_type, dml_statistics.inserted_row_count AS added, dml_statistics.deleted_row_count AS removed
FROM ${regional(ctx, "JOBS_BY_PROJECT")}
WHERE creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
  AND destination_table.dataset_id = @dataset AND destination_table.table_id = @table AND ${WRITES}
ORDER BY creation_time DESC
LIMIT 200`,
    { dataset, table },
  );

export const tableHistory = defineResource({
  id: "table-history",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) =>
    (await writes(ctx, dataset, table)).map((row) => {
      const at = String(row.creation_time);
      const sql = `SELECT *\nFROM \`${ctx.config.projectId}.${dataset}.${table}\`\n  FOR SYSTEM_TIME AS OF TIMESTAMP '${at}'\nLIMIT 100`;
      return {
        at,
        change: String(row.statement_type ?? "").replaceAll("_", " "),
        by: row.user_email,
        added: row.added === null ? "-" : count(Number(row.added)),
        removed: row.removed === null ? "-" : count(Number(row.removed)),
        open: `/sql?sql=${encodeURIComponent(sql)}`,
      };
    }),
});

export const tableFreshness = defineResource({
  id: "table-freshness",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) => {
    const days = new Map<number, number>();
    for (const row of await writes(ctx, dataset, table)) {
      const day = Date.parse(String(row.creation_time).slice(0, 10));
      days.set(day, (days.get(day) ?? 0) + Number(row.added ?? 0));
    }
    return [...days]
      .map(([time, value]) => ({ time, value }))
      .sort((a, b) => a.time - b.time);
  },
});

export const staleTables = defineResource({
  id: "stale-tables",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext): Promise<SummaryData> => ({
    empty: "Every table changed as often as it usually does",
    items: (
      await ask(
        ctx,
        `SELECT destination_table.dataset_id AS dataset, destination_table.table_id AS name, MAX(end_time) AS last,
  TIMESTAMP_DIFF(MAX(end_time), MIN(end_time), MINUTE) / (COUNT(*) - 1) AS every
FROM ${regional(ctx, "JOBS_BY_PROJECT")}
WHERE creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 14 DAY) AND ${WRITES}
  AND NOT STARTS_WITH(destination_table.dataset_id, '_')
GROUP BY dataset, name
HAVING COUNT(*) >= 4 AND TIMESTAMP_DIFF(CURRENT_TIMESTAMP(), last, MINUTE) > 2 * every
ORDER BY last
LIMIT 10`,
      )
    ).map((row) => {
      const minutes = Number(row.every);
      const usually =
        minutes < 90
          ? `every ${Math.round(minutes)} min`
          : `every ${Math.round(minutes / 60)} h`;
      return {
        key: `${row.dataset}.${row.name}`,
        title: String(row.name),
        atLabel: "Changed",
        at: String(row.last),
        detail: `${row.dataset} · usually ${usually}`,
        path: `/catalog/${ctx.config.projectId}.${row.dataset}.${row.name}?tab=Freshness`,
      };
    }),
  }),
});

export const tableLineage = defineResource({
  id: "table-lineage",
  input: objectInput,
  query: async (
    { dataset, table },
    ctx: BigQueryContext,
  ): Promise<LineageData> => {
    const edges = await ask(
      ctx,
      `SELECT destination_table.dataset_id AS to_dataset, destination_table.table_id AS to_name, r.dataset_id AS from_dataset, r.table_id AS from_name
FROM ${regional(ctx, "JOBS_BY_PROJECT")}, UNNEST(referenced_tables) AS r
WHERE creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY) AND ${WRITES}
  AND NOT STARTS_WITH(destination_table.dataset_id, '_')
  AND ((destination_table.dataset_id = @dataset AND destination_table.table_id = @table)
    OR (r.dataset_id = @dataset AND r.table_id = @table))
GROUP BY to_dataset, to_name, from_dataset, from_name
LIMIT 100`,
      { dataset, table },
    );
    const self = `${dataset}.${table}`;
    const side = (near: "from" | "to", far: "from" | "to") =>
      edges.flatMap((edge): LineageNode[] => {
        const name = `${edge[`${far}_dataset`]}.${edge[`${far}_name`]}`;
        return `${edge[`${near}_dataset`]}.${edge[`${near}_name`]}` === self &&
          name !== self
          ? [
              {
                name: String(edge[`${far}_name`]),
                detail: String(edge[`${far}_dataset`]),
                path: `/catalog/${ctx.config.projectId}.${name}?tab=Lineage`,
              },
            ]
          : [];
      });
    return {
      subject: { name: table, detail: dataset },
      upstream: {
        empty: "Nothing wrote it in the last 7 days",
        items: side("to", "from"),
      },
      downstream: {
        empty: "Nothing read it into a table in the last 7 days",
        items: side("from", "to"),
      },
    };
  },
});

export const tablePartitions = defineResource({
  id: "table-partitions",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) =>
    (
      await ask(
        ctx,
        `SELECT partition_id, total_rows, total_logical_bytes, last_modified_time
FROM ${ofDataset(ctx, dataset, "PARTITIONS")}
WHERE table_name = @table AND partition_id IS NOT NULL
ORDER BY partition_id DESC
LIMIT 200`,
        { table },
      )
    ).map((row) => ({
      partition: row.partition_id,
      rows: count(Number(row.total_rows)),
      size: bytes(Number(row.total_logical_bytes)),
      modified: row.last_modified_time,
    })),
});
