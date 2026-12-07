import {
  Button,
  CodeBlock,
  ColumnsPanel,
  DataPreview,
  definePage,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import {
  analyzeTable,
  reindexIndex,
  summarizeTable,
  vacuumTable,
} from "../actions/maintenance.js";
import {
  catalogObject,
  objectColumns,
  objectConstraints,
  objectIndexes,
  objectPreview,
  objectPreviewColumns,
} from "../resources/catalog.js";

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;

export const objectPage = definePage({
  path: "/catalog/:database/:schema/:kind/:name",
  render: ({ params }) => {
    const kind = params.kind as
      | "table"
      | "partitioned"
      | "view"
      | "matview"
      | "foreign"
      | "sequence"
      | "function";
    const isTable = kind === "table" || kind === "partitioned";
    const isRelation =
      isTable || kind === "view" || kind === "matview" || kind === "foreign";
    const sql = `SELECT *\nFROM ${quote(params.schema)}.${quote(params.name)}\nLIMIT 100;`;
    const ddl = Resource({
      source: catalogObject({
        database: params.database,
        schema: params.schema,
        kind,
        name: params.name,
      }),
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
            link: `/catalog?schema=${encodeURIComponent(params.schema)}`,
          },
        ],
        actions: isTable
          ? [
              Button({
                label: "Analyze",
                variant: "secondary",
                action: analyzeTable({
                  schema: params.schema,
                  name: params.name,
                }),
              }),
              Button({
                label: "Vacuum",
                variant: "secondary",
                action: vacuumTable({
                  schema: params.schema,
                  name: params.name,
                }),
                confirmation: {
                  title: `Vacuum ${params.schema}.${params.name}?`,
                  description:
                    "Runs VACUUM (ANALYZE) to reclaim dead tuples and refresh planner statistics.",
                  confirmLabel: "Vacuum",
                },
              }),
            ]
          : undefined,
      }),
      isRelation
        ? Tabs({
            items: [
              {
                label: "Columns",
                content: ColumnsPanel({
                  source: objectColumns({
                    schema: params.schema,
                    name: params.name,
                  }),
                  summarize: summarizeTable,
                  input: { schema: params.schema, table: params.name },
                  storage: isTable,
                }),
              },
              {
                label: "Data",
                content: DataPreview({
                  sqlPath: `/sql?sql=${encodeURIComponent(sql)}`,
                  rows: objectPreview({
                    schema: params.schema,
                    name: params.name,
                  }),
                  columns: objectPreviewColumns({
                    schema: params.schema,
                    name: params.name,
                  }),
                }),
              },
              ...(isTable
                ? [
                    {
                      label: "Indexes",
                      content: Table({
                        source: objectIndexes({
                          schema: params.schema,
                          name: params.name,
                        }),
                        variant: "records",
                        noun: "index",
                        columns: [
                          {
                            id: "name",
                            label: "Index",
                            strong: true,
                            tags: { field: "tags" },
                            detail: { field: "definition" },
                            width: "minmax(260px, 1fr)",
                          },
                          {
                            id: "stateLabel",
                            label: "State",
                            format: "status",
                            tone: "stateTone",
                            width: "90px",
                          },
                          { id: "sizeLabel", label: "Size", width: "90px" },
                          { id: "scansLabel", label: "Scans", width: "80px" },
                        ],
                        rowActions: [
                          {
                            label: "Rebuild index",
                            icon: "reload",
                            action: reindexIndex,
                            input: { schema: "schema", name: "name" },
                            confirmation: {
                              title: "Rebuild {name}?",
                              description:
                                "Runs REINDEX INDEX CONCURRENTLY, allowing reads and writes while it builds a new copy.",
                              confirmLabel: "Rebuild",
                            },
                          },
                        ],
                      }),
                    },
                    {
                      label: "Constraints",
                      content: Table({
                        source: objectConstraints({
                          schema: params.schema,
                          name: params.name,
                        }),
                        variant: "records",
                        noun: "constraint",
                        columns: [
                          {
                            id: "name",
                            label: "Constraint",
                            strong: true,
                            width: "minmax(200px, 1fr)",
                          },
                          { id: "type", label: "Type", width: "110px" },
                          {
                            id: "definition",
                            label: "Definition",
                            mono: true,
                            width: "minmax(260px, 1.6fr)",
                          },
                        ],
                      }),
                    },
                  ]
                : []),
              { label: "DDL", content: ddl },
            ],
          })
        : Resource({
            source: catalogObject({
              database: params.database,
              schema: params.schema,
              kind,
              name: params.name,
            }),
            content:
              kind === "sequence"
                ? [StatTiles({ field: "sequenceTiles" }), ddl]
                : ddl,
          }),
    ];
  },
});
