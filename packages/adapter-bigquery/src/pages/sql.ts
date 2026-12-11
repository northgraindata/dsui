import {
  definePage,
  PageHeader,
  pageArtwork,
  SqlWorkbench,
} from "@northgraindata/dsui-adapter-sdk";
import { estimateQuery, runQuery } from "../actions.js";
import { workbenchSchema } from "../resources.js";

export const sqlPage = definePage({
  path: "/sql",
  render: ({ query }) => [
    PageHeader({ title: "SQL", art: pageArtwork("query") }),
    SqlWorkbench({
      schema: workbenchSchema({}),
      run: runQuery,
      estimate: estimateQuery,
      initialSql: query.get("sql") ?? "SELECT SESSION_USER() AS user_name",
      preferInitialSql: query.has("sql"),
    }),
  ],
});
