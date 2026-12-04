import {
  definePage,
  PageHeader,
  pageArtwork,
  SqlWorkbench,
} from "@northgraindata/dsui-adapter-sdk";
import { analyzeQuery, explainQuery, runQuery } from "../actions/run-query.js";
import { analyzeAvailable, workbenchSchema } from "../resources/workbench.js";

export const queryPage = definePage({
  path: "/query",
  render: ({ query }) => [
    PageHeader({ title: "SQL", art: pageArtwork("query") }),
    SqlWorkbench({
      schema: workbenchSchema(),
      run: runQuery,
      explain: explainQuery,
      analyze: { action: analyzeQuery, available: analyzeAvailable() },
      download: { formats: ["CSV", "JSON"] },
      initialSql: query.get("sql") ?? "SELECT version() AS duckdb_version;",
      preferInitialSql: query.has("sql"),
    }),
  ],
});
