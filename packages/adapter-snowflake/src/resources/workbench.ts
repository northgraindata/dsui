import {
  defineResource,
  poll,
  type WorkbenchSchema,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { quoteIdentifier } from "../client.js";
import type { SnowflakeContext } from "../context.js";

const emptyInput = z.object({});

export const workbenchSchema = defineResource<
  typeof emptyInput,
  WorkbenchSchema,
  SnowflakeContext
>({
  id: "workbench-schema",
  input: emptyInput,
  query: async (_, ctx): Promise<WorkbenchSchema> => {
    const dbs = await ctx.client.listDatabases();
    const targetDb =
      ctx.config.database ||
      dbs.find(
        (d) => d.name !== "SNOWFLAKE" && d.name !== "SNOWFLAKE_SAMPLE_DATA",
      )?.name ||
      dbs[0]?.name;
    if (!targetDb) return { relations: [] };

    const schemaList = await ctx.client.listSchemas(targetDb);
    const visibleSchemas = schemaList
      .filter((s) => s.name !== "INFORMATION_SCHEMA")
      .slice(0, 6);

    const relations = (
      await Promise.all(
        visibleSchemas.map(async (s) => {
          const rels = await ctx.client
            .listRelations(targetDb, s.name)
            .catch(() => []);
          return Promise.all(
            rels.slice(0, 20).map(async (r) => {
              const cols = await ctx.client
                .listColumns(targetDb, s.name, r.name)
                .catch(() => []);
              return {
                schema: `${targetDb}.${s.name}`,
                name: r.name,
                kind: (r.kind === "VIEW" ? "view" : "table") as
                  | "table"
                  | "view",
                qualified: [targetDb, s.name, r.name]
                  .map(quoteIdentifier)
                  .join("."),
                columns: cols.map((c) => ({
                  name: c.name,
                  type: c.type,
                  nullable: c.nullable,
                })),
              };
            }),
          );
        }),
      )
    ).flat();

    return { database: targetDb, relations };
  },
  refresh: poll("60s"),
});
