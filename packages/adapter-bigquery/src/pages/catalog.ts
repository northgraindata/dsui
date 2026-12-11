import {
  Chart,
  CodeBlock,
  Collection,
  ColumnsPanel,
  DataPreview,
  definePage,
  KeyValue,
  Lineage,
  PageHeader,
  pageArtwork,
  Section,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { summarizeColumns } from "../actions.js";
import {
  tableFreshness,
  tableHistory,
  tableLineage,
  tablePartitions,
} from "../resources/history.js";
import { routineDetails } from "../resources/routines.js";
import {
  catalogPage as catalogList,
  columns,
  KINDS,
  previewRows,
  tableDdl,
  tableDetails,
} from "../resources.js";

export const catalogPage = definePage({
  path: "/catalog",
  render: ({ query }) => [
    PageHeader({ title: "Catalog", art: pageArtwork("tables") }),
    Table({
      source: catalogList({}),
      variant: "records",
      noun: "object",
      paged: {
        search: "Search the catalog",
        initial: query.get("dataset")
          ? { dataset: query.get("dataset") ?? "" }
          : {},
        filters: [
          {
            param: "kind",
            label: "All types",
            options: Object.entries(KINDS).map(([value, label]) => ({
              value,
              label,
            })),
          },
          { param: "dataset", label: "All datasets", options: [] },
        ],
      },
      columns: [
        {
          id: "name",
          label: "Name",
          strong: true,
          detail: { field: "dataset" },
          icon: { field: "icon", label: "kind" },
          width: "minmax(230px, 1fr)",
        },
        { id: "kind", label: "Type", width: "140px" },
        { id: "rows", label: "Rows", width: "100px" },
        { id: "size", label: "Size", width: "96px" },
        { id: "partitioned", label: "Partitioned by", width: "140px" },
        { id: "clustered", label: "Clustered by", width: "170px" },
        {
          id: "altered",
          label: "Last altered",
          format: "datetime",
          width: "140px",
        },
      ],
      rowLink: { path: "/catalog", params: {}, field: "path" },
    }),
  ],
});

/** A dataset's and a table's ID have no dot; a project's ID may. */
export function tableOf(key: string) {
  const parts = key.split(".");
  const table = parts.pop() ?? "";
  return { dataset: parts.pop() ?? "", table };
}

const TABS = [
  "Columns",
  "Data",
  "Lineage",
  "Freshness",
  "History",
  "Details",
  "Partitions",
  "DDL",
];

export const objectPage = definePage({
  path: "/catalog/:key",
  render: ({ params, query }) => {
    const key = decodeURIComponent(params.key ?? "");
    const input = tableOf(key);
    const cols = columns(input);
    const sql = `SELECT *\nFROM \`${key}\`\nLIMIT 100`;
    return [
      PageHeader({
        title: input.table,
        art: pageArtwork("tables"),
        variant: "detail",
        crumbs: [
          { label: "Catalog", link: "/catalog" },
          {
            label: input.dataset,
            link: `/catalog?dataset=${encodeURIComponent(input.dataset)}`,
          },
        ],
      }),
      Tabs({
        defaultIndex: Math.max(0, TABS.indexOf(query.get("tab") ?? "")),
        items: [
          {
            label: "Columns",
            content: ColumnsPanel({
              source: cols,
              summarize: summarizeColumns,
              summarizeNote: "Reads all rows, which BigQuery bills",
              input,
              nested: true,
            }),
          },
          {
            label: "Data",
            content: DataPreview({
              rows: previewRows(input),
              columns: cols,
              sqlPath: `/sql?sql=${encodeURIComponent(sql)}`,
            }),
          },
          {
            label: "Lineage",
            content: Lineage({
              title: "Lineage",
              source: tableLineage(input),
            }),
          },
          {
            label: "Freshness",
            content: Section({
              title: "Rows added per day, last 7 days",
              content: Chart({
                source: tableFreshness(input),
                label: "Rows added",
                windows: [{ label: "7d", secs: 7 * 86_400 }],
              }),
            }),
          },
          {
            label: "History",
            content: Table({
              source: tableHistory(input),
              variant: "records",
              noun: "change",
              columns: [
                {
                  id: "at",
                  label: "When",
                  format: "datetime",
                  width: "160px",
                },
                {
                  id: "change",
                  label: "Change",
                  detail: { field: "by" },
                  width: "minmax(220px, 1fr)",
                },
                { id: "added", label: "Rows added", width: "120px" },
                { id: "removed", label: "Rows removed", width: "120px" },
              ],
              rowActions: [
                {
                  label: "Query the table as it was before",
                  icon: "clock",
                  link: { path: "/sql", params: {}, field: "open" },
                },
              ],
            }),
          },
          {
            label: "Details",
            content: KeyValue({
              title: "Details",
              source: tableDetails(input),
            }),
          },
          {
            label: "Partitions",
            content: Table({
              source: tablePartitions(input),
              variant: "records",
              noun: "partition",
              columns: [
                {
                  id: "partition",
                  label: "Partition",
                  strong: true,
                  width: "minmax(180px, 1fr)",
                },
                { id: "rows", label: "Rows", width: "120px" },
                { id: "size", label: "Size", width: "120px" },
                {
                  id: "modified",
                  label: "Last changed",
                  format: "datetime",
                  width: "160px",
                },
              ],
            }),
          },
          {
            label: "DDL",
            content: Collection({
              source: tableDdl(input),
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

const routine = (path: "/routines/:key" | "/models/:key") =>
  definePage({
    path,
    render: ({ params }) => {
      const key = decodeURIComponent(params.key ?? "");
      const input = tableOf(key);
      const source = routineDetails({
        ...input,
        model: path === "/models/:key",
      });
      return [
        PageHeader({
          title: input.table,
          art: pageArtwork("query"),
          variant: "detail",
          crumbs: [{ label: "Catalog", link: "/catalog" }],
        }),
        Collection({
          source,
          content: [
            KeyValue({ title: "Details", field: "details" }),
            Collection({
              field: "definitions",
              content: CodeBlock({
                label: "Definition",
                value: { field: "text" },
                language: "sql",
              }),
            }),
          ],
        }),
      ];
    },
  });

export const routinePage = routine("/routines/:key");
export const modelPage = routine("/models/:key");
