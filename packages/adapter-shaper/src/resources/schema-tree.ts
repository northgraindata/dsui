import {
  defineResource,
  type WorkbenchSchema,
} from "@northgraindata/dsui-adapter-sdk";
import type { ShaperContext, ShaperDatabase } from "../context.js";

const quoted = (name: string) =>
  /^[a-z_][a-z0-9_]*$/.test(name) ? name : `"${name.replaceAll('"', '""')}"`;

/**
 * Every table and view at once, as the SQL page lists them. With one database
 * a statement needs only the schema, and nothing for `main`.
 */
export function workbenchSchema(
  databases: readonly ShaperDatabase[],
): WorkbenchSchema {
  const single = databases.length === 1 ? databases[0] : undefined;
  return {
    ...(single ? { database: single.name } : {}),
    relations: databases.flatMap((database) =>
      database.schemas.flatMap((namespace) =>
        namespace.relations.map((relation) => {
          const schema = single
            ? namespace.name
            : `${database.name}.${namespace.name}`;
          const parts = single
            ? namespace.name === "main"
              ? [relation.name]
              : [namespace.name, relation.name]
            : [database.name, namespace.name, relation.name];
          return {
            schema,
            name: relation.name,
            kind: relation.kind,
            qualified: parts.map(quoted).join("."),
            comment: relation.comment,
            columns: relation.columns,
            definition: relation.definition,
          };
        }),
      ),
    ),
  };
}

export const schemaTree = defineResource({
  id: "schema-tree",
  query: async (_input: undefined, ctx: ShaperContext) =>
    workbenchSchema(await ctx.client.getSchema()),
});
