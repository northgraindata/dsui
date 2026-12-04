import {
  type ActionRuntimeContext,
  defineAction,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DbtContext } from "../context.js";
import { docsHtml } from "../docs/html.js";
import { loadDocs } from "../resources/docs.js";

type Context = DbtContext & ActionRuntimeContext & ResourceRuntimeContext;

/** A download passes through an action result, so it stays this small. */
const MAX_BYTES = 24 * 1024 * 1024;

export const exportDocs = defineAction({
  id: "export-docs",
  safe: true,
  description:
    "Writes the dbt documentation, or one page of it, as a single HTML file.",
  input: z.object({
    only: z.string().optional(),
    sql: z.boolean().default(false),
    statistics: z.boolean().default(false),
  }),
  run: async ({ only, sql, statistics }, context: ActionRuntimeContext) => {
    const { docs, project } = await loadDocs(context as Context);
    const html = docsHtml(docs, {
      only,
      statistics,
      sql: sql
        ? new Map(
            project.resources.map((item) => [
              item.key,
              { raw: item.sql, compiled: item.compiledSql },
            ]),
          )
        : undefined,
    });
    const bytes = Buffer.from(html);
    if (bytes.byteLength > MAX_BYTES)
      throw new Error(
        "The file would be larger than 24 MB. Leave the SQL out, or export one page.",
      );
    const name = only
      ? (docs.resources.find((item) => item.key === only)?.name ?? "page")
      : docs.projectName;
    return {
      filename: `${name.replace(/[^A-Za-z0-9_.-]/g, "_")}-docs.html`,
      base64: bytes.toString("base64"),
    };
  },
});
