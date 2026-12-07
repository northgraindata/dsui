/* The documentation pages, fed by the adapter's `docs` resource. */
import type {
  ComponentProps,
  DataSource,
} from "@northgraindata/dsui-adapter-sdk";
import { useData } from "@northgraindata/dsui-adapter-sdk/components/ui/use-data";
import { useCallback, useMemo } from "react";
import type { Docs as DocsData } from "../docs/model";
import { Docs } from "./docs/docs";
import { DocsContext, type DocsContextValue } from "./docs/kit";
import { indexDocs } from "./docs/project";
import { docsStyles } from "./docs/styles";

const source: DataSource = {
  kind: "resource-binding",
  resourceId: "docs",
  input: undefined,
};

export default function DocsView({ client, node }: ComponentProps) {
  const id =
    node.kind === "custom"
      ? ((node.props.props as { id?: string } | undefined)?.id ?? "")
      : "";
  const { data, error, reload } = useData<DocsData>(client, source);
  const index = useMemo(() => (data ? indexDocs(data) : undefined), [data]);
  const sqlOf = useCallback(
    async (key: string) => {
      const rows = (await client.executeResource({
        resourceId: "docs-sql",
        input: { key },
      })) as { raw: string; compiled: string }[];
      return rows[0] ?? { raw: "", compiled: "" };
    },
    [client],
  );
  const value = useMemo<DocsContextValue | undefined>(
    () =>
      index && {
        index,
        sqlOf,
        go: (path) => client.navigate(path),
        exportDocs: async (input) => {
          const result = await client.executeAction({
            actionId: "export-docs",
            input,
          });
          if (result.status !== "success")
            throw new Error(result.message ?? "Export failed");
          return result.data;
        },
      },
    [client, index, sqlOf],
  );
  // The address bar holds the service's prefix, which a shared link needs.
  const service = location.pathname.split("/docs")[0] ?? "";
  return (
    <div className="dbt-docs" data-reading={Boolean(id)}>
      <style>{docsStyles}</style>
      {value ? (
        <DocsContext.Provider value={value}>
          <Docs id={id} service={service} />
        </DocsContext.Provider>
      ) : error ? (
        <div className="db-state" role="alert">
          <strong>The documentation could not be read</strong>
          <p>{error}</p>
          <button type="button" className="ax-link" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <div className="db-state" role="status">
          Reading the documentation…
        </div>
      )}
    </div>
  );
}
