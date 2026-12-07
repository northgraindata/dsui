import {
  CodeBlock,
  ColumnsPanel,
  DataPreview,
  definePage,
  PageHeader,
  pageArtwork,
  Resource,
  Stack,
  StatTiles,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { summarizeTable } from "../actions/schema.js";
import type { CatalogItem } from "../context.js";
import {
  tableColumnList,
  tableColumns,
  tableIndexes,
  tablePreview,
} from "../resources/catalog.js";
import { catalogItem } from "../resources/catalog-page.js";

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
const qualified = (database: string, schema: string, name: string) =>
  [database, schema, name].map(quote).join(".");
const isCatalogKind = (value: string): value is CatalogItem["kind"] =>
  value === "table" ||
  value === "view" ||
  value === "macro" ||
  value === "sequence";

export const relationPage = definePage({
  path: "/catalog/:database/:schema/:kind/:name",
  render: ({ params }) => {
    if (!isCatalogKind(params.kind))
      throw new Error("Unknown catalog object type");
    const kind = params.kind;
    const isRelation = params.kind === "table" || params.kind === "view";
    const sql = `SELECT *\nFROM ${qualified(params.database, params.schema, params.name)}\nLIMIT 100;`;
    const ddl = Resource({
      source: catalogItem({ ...params, kind }),
      content: CodeBlock({
        label: "Definition",
        value: { field: "definition" },
        language: "sql",
      }),
    });
    return [
      PageHeader({
        title: params.name,
        art: pageArtwork("tables"),
        crumbs: [
          { label: "Catalog", link: "/catalog" },
          {
            label: `${params.database}.${params.schema}`,
            link: `/catalog?database=${encodeURIComponent(params.database)}&schema=${encodeURIComponent(params.schema)}`,
          },
        ],
      }),
      isRelation
        ? Tabs({
            items: [
              {
                label: "Columns",
                content: Stack({
                  content: [
                    ColumnsPanel({
                      source: tableColumnList({
                        database: params.database,
                        schema: params.schema,
                        table: params.name,
                        kind: kind === "view" ? "view" : "table",
                      }),
                      indexes: tableIndexes({
                        database: params.database,
                        schema: params.schema,
                        table: params.name,
                      }),
                      summarize: summarizeTable,
                      input: {
                        database: params.database,
                        schema: params.schema,
                        table: params.name,
                      },
                      storage: kind === "table",
                    }),
                  ],
                }),
              },
              {
                label: "Data",
                content: DataPreview({
                  sqlPath: `/query?sql=${encodeURIComponent(sql)}`,
                  rows: tablePreview({
                    database: params.database,
                    schema: params.schema,
                    table: params.name,
                  }),
                  columns: tableColumns({
                    database: params.database,
                    schema: params.schema,
                    table: params.name,
                  }),
                }),
              },
              { label: "DDL", content: ddl },
            ],
          })
        : Resource({
            source: catalogItem({ ...params, kind }),
            content:
              params.kind === "sequence"
                ? [StatTiles({ field: "sequenceTiles" }), ddl]
                : ddl,
          }),
    ];
  },
});
