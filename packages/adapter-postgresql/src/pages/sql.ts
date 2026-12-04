import {
  definePage,
  PageHeader,
  pageArtwork,
  SqlWorkbench,
} from "@northgraindata/dsui-adapter-sdk";
import { analyzeQuery, explainQuery, runQuery } from "../actions/run-query.js";
import { analyzeAvailable, workbenchSchema } from "../resources/catalog.js";

export const sqlPage = definePage({
  path: "/sql",
  render: ({ query }) => [
    PageHeader({ title: "SQL", art: pageArtwork("query") }),
    SqlWorkbench({
      schema: workbenchSchema(),
      run: runQuery,
      explain: explainQuery,
      analyze: { action: analyzeQuery, available: analyzeAvailable() },
      download: { formats: ["CSV", "JSON"] },
      initialSql:
        query.get("sql") ??
        "SELECT version() AS server_version, current_database() AS database;",
      preferInitialSql: query.has("sql"),
    }),
  ],
});
