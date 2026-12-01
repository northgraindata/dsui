import {
  CodeBlock,
  Collection,
  ColumnsPanel,
  DataPreview,
  definePage,
  KeyValue,
  PageHeader,
  pageArtwork,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { runQuery } from "../actions.js";
import { catalogPage as catalogListPage } from "../resources/lists.js";
import {
  columns,
  previewRows,
  relationDdl,
  relationDetails,
} from "../resources.js";

export const catalogPage = definePage({
  path: "/catalog",
  render: ({ query }) => [
    PageHeader({ title: "Catalog", art: pageArtwork("tables") }),
    Table({
      source: catalogListPage({}),
      variant: "records",
      noun: "object",
      paged: {
        search: "Search the catalog",
        initial: {
          ...(query.get("database")
            ? { database: query.get("database") ?? "" }
            : {}),
          ...(query.get("schema") ? { schema: query.get("schema") ?? "" } : {}),
        },
        filters: [
          { param: "database", label: "Database", options: [] },
          { param: "schema", label: "All schemas", options: [] },
          { param: "kind", label: "All kinds", options: [] },
        ],
      },
      columns: [
        {
          id: "name",
          label: "Name",
          strong: true,
          detail: { field: "schema" },
          width: "minmax(230px, 1fr)",
        },
        { id: "kind", label: "Kind", width: "130px" },
        { id: "rowCount", label: "Rows", width: "100px" },
      ],
      rowLink: { path: "/catalog/:key", params: { key: "id" } },
    }),
  ],
});

const OBJECT_TABS = ["Columns", "Data", "Details", "DDL"];

export const objectPage = definePage({
  path: "/catalog/:key",
  render: ({ params, query }) => {
    const rawKey = decodeURIComponent(params.key ?? "");
    const [database = "", schema = "", relation = ""] = rawKey.split(".");
    const details = relationDetails({ database, schema, relation });
    const cols = columns({ database, schema, relation });
    const openSql = `/sql?sql=${encodeURIComponent(`SELECT *\nFROM ${rawKey}\nLIMIT 100;`)}`;
    const wanted = query.get("tab") ?? "";
    const defaultIndex = Math.max(0, OBJECT_TABS.indexOf(wanted));

    return [
      PageHeader({
        title: relation || rawKey,
        art: pageArtwork("tables"),
        variant: "detail",
        crumbs: [
          { label: "Catalog", link: "/catalog" },
          {
            label: `${database}.${schema}`,
            link: `/catalog?database=${encodeURIComponent(database)}&schema=${encodeURIComponent(schema)}`,
          },
        ],
      }),
      Tabs({
        defaultIndex,
        items: [
          {
            label: "Columns",
            content: ColumnsPanel({
              source: cols,
              summarize: runQuery,
              input: { database, schema, relation },
            }),
          },
          {
            label: "Data",
            content: DataPreview({
              rows: previewRows({ database, schema, relation }),
              columns: cols,
              sqlPath: openSql,
            }),
          },
          {
            label: "Details",
            content: KeyValue({
              title: "Details",
              source: details,
            }),
          },
          {
            label: "DDL",
            content: Collection({
              source: relationDdl({ database, schema, relation }),
              content: CodeBlock({
                label: "Definition",
                value: { field: "ddl" },
                language: "sql",
              }),
            }),
          },
        ],
      }),
    ];
  },
});
