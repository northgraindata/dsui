import {
  Button,
  CodeBlock,
  ColumnsPanel,
  DataPreview,
  definePage,
  Form,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
  Tabs,
  TextInput,
} from "@northgraindata/dsui-adapter-sdk";
import { summarizeTable, tableCommand, tableCommandInput } from "../actions.js";
import {
  chTableColumns,
  chTablePartitions,
  chTablePreview,
  chTablePreviewColumns,
  tableDetail,
} from "../resources/catalog.js";

const quote = (id: string) => `\`${id.replaceAll("`", "``")}\``;

export const tablePage = definePage({
  path: "/catalog/:database/:table",
  render: ({ params }) => {
    const sql = `SELECT *\nFROM ${quote(params.database)}.${quote(params.table)}\nLIMIT 100`;
    return [
      PageHeader({
        title: params.table,
        art: pageArtwork("tables"),
        crumbs: [
          { label: "Catalog", link: "/catalog" },
          {
            label: params.database,
            link: `/catalog?database=${encodeURIComponent(params.database)}`,
          },
        ],
        actions: Button({
          label: "Optimize",
          variant: "secondary",
          dialog: {
            title: `Optimize ${params.database}.${params.table}`,
            description:
              "Runs OPTIMIZE TABLE to merge parts. Type the full database.table name to confirm.",
            content: Form({
              schema: tableCommandInput,
              fields: [
                TextInput({
                  name: "confirmTarget",
                  label: "Confirm table",
                  placeholder: `${params.database}.${params.table}`,
                }),
              ],
              onSubmit: tableCommand,
              submitLabel: "Optimize",
            }),
          },
        }),
      }),
      Resource({
        source: tableDetail({
          database: params.database,
          table: params.table,
        }),
        content: StatTiles({ field: "tiles" }),
      }),
      Tabs({
        items: [
          {
            label: "Columns",
            content: ColumnsPanel({
              source: chTableColumns({
                database: params.database,
                table: params.table,
              }),
              summarize: summarizeTable,
              input: { database: params.database, table: params.table },
              storage: true,
            }),
          },
          {
            label: "Data",
            content: DataPreview({
              sqlPath: `/sql?sql=${encodeURIComponent(sql)}`,
              rows: chTablePreview({
                database: params.database,
                table: params.table,
              }),
              columns: chTablePreviewColumns({
                database: params.database,
                table: params.table,
              }),
            }),
          },
          {
            label: "Partitions",
            content: Table({
              source: chTablePartitions({
                database: params.database,
                table: params.table,
              }),
              variant: "records",
              noun: "partition",
              columns: [
                {
                  id: "partition",
                  label: "Partition",
                  mono: true,
                  strong: true,
                  width: "minmax(160px, 1fr)",
                },
                { id: "parts", label: "Parts", width: "80px" },
                { id: "rowsLabel", label: "Rows", width: "90px" },
                { id: "sizeLabel", label: "On disk", width: "90px" },
                { id: "ratioLabel", label: "Ratio", width: "80px" },
              ],
            }),
          },
          {
            label: "DDL",
            content: Resource({
              source: tableDetail({
                database: params.database,
                table: params.table,
              }),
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
