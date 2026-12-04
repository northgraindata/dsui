import {
  defineResource,
  poll,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DbtContext } from "../context.js";
import { type Docs, parseDocs } from "../docs/model.js";
import { parseProject } from "../project.js";
import { fileOf } from "./files.js";

type Context = DbtContext & ResourceRuntimeContext;

export async function loadDocs(ctx: Context) {
  const [manifest, catalog] = await Promise.all([
    fileOf(ctx, "manifest.json"),
    fileOf(ctx, "catalog.json"),
  ]);
  if (!manifest.data)
    throw new Error(
      manifest.warning ??
        "There is no manifest.json yet. Run dbt docs generate.",
    );
  const project = parseProject(manifest.data, catalog.data);
  const docs: Docs = parseDocs(project, manifest.data, catalog.data);
  return { docs, project };
}

export const docsResource = defineResource({
  id: "docs",
  description:
    "The dbt project's documentation: descriptions, columns, owners, metrics, macros and exposures.",
  query: async (_: undefined, ctx: Context) => (await loadDocs(ctx)).docs,
  refresh: poll("60s"),
});

export const docsSqlResource = defineResource({
  id: "docs-sql",
  input: z.object({ key: z.string() }),
  query: async ({ key }, ctx: Context) => {
    const item = (await loadDocs(ctx)).project.resources.find(
      (other) => other.key === key,
    );
    return [{ raw: item?.sql ?? "", compiled: item?.compiledSql ?? "" }];
  },
});
