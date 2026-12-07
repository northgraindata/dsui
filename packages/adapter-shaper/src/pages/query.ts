import {
  definePage,
  PageHeader,
  SqlWorkbench,
} from "@northgraindata/dsui-adapter-sdk";
import { downloadQuery } from "../actions/data.js";
import { runQuery } from "../actions/sql.js";
import { art } from "../art.js";
import { schemaTree } from "../resources/schema-tree.js";

export const queryPage = definePage({
  path: "/query",
  render: ({ query }) => [
    PageHeader({ title: "SQL", art: art.query }),
    SqlWorkbench({
      schema: schemaTree(),
      run: runQuery,
      download: { action: downloadQuery, formats: ["csv", "xlsx", "json"] },
      handOver: { label: "Save as dashboard", path: "/dashboards/new" },
      initialSql: query.get("sql") ?? "SELECT 1;",
    }),
  ],
});
