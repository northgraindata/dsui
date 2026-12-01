import {
  definePage,
  PageHeader,
  pageArtwork,
  SqlWorkbench,
} from "@northgraindata/dsui-adapter-sdk";
import { explainQuery, runQuery } from "../actions.js";
import { workbenchSchema } from "../resources/workbench.js";

const STARTER_SQL =
  "SELECT CURRENT_ACCOUNT() AS ACCOUNT, CURRENT_USER() AS USER_NAME, CURRENT_ROLE() AS ROLE_NAME, CURRENT_WAREHOUSE() AS WAREHOUSE;";

export const sqlPage = definePage({
  path: "/sql",
  render: ({ query }) => [
    PageHeader({ title: "SQL", art: pageArtwork("query") }),
    SqlWorkbench({
      schema: workbenchSchema({}),
      run: runQuery,
      explain: explainQuery,
      download: { formats: ["CSV", "JSON"] },
      initialSql: query.get("sql") ?? STARTER_SQL,
      preferInitialSql: query.has("sql"),
    }),
  ],
});
