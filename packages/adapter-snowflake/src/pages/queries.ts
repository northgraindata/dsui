import {
  CodeBlock,
  Collection,
  definePage,
  KeyValue,
  PageHeader,
  pageArtwork,
  Section,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { cancelQuery } from "../actions.js";
import { queriesPage as queriesListPage } from "../resources/lists.js";
import { queryDetail, queryText } from "../resources.js";

export const queriesPage = definePage({
  path: "/queries",
  render: ({ query }) => [
    PageHeader({ title: "Queries", art: pageArtwork("performance") }),
    Table({
      source: queriesListPage({}),
      variant: "records",
      noun: "query",
      paged: {
        stacked: true,
        search: "Search query text or ID",
        initial: {
          ...(query.get("show") ? { show: query.get("show") ?? "" } : {}),
        },
        filters: [
          {
            param: "show",
            label: "All",
            style: "segments",
            options: [
              { label: "Running", value: "running", tone: "info" },
              { label: "Failed", value: "failed", tone: "unavailable" },
            ],
          },
          { param: "user", label: "Any user", options: [] },
          { param: "warehouse", label: "Any warehouse", options: [] },
        ],
      },
      rowStatus: { label: "status", tone: "statusTone" },
      columns: [
        {
          id: "startedAt",
          label: "Started",
          format: "datetime",
          width: "140px",
        },
        {
          id: "sql",
          label: "Query",
          mono: true,
          detail: { field: "detail" },
          width: "minmax(240px, 1fr)",
        },
        {
          id: "user",
          label: "User",
          detail: { field: "warehouse" },
          width: "150px",
        },
        {
          id: "duration",
          label: "Duration",
          width: "90px",
        },
        {
          id: "bytesScanned",
          label: "Scanned",
          width: "96px",
        },
      ],
      rowLink: { path: "/queries/:queryId", params: { queryId: "id" } },
      rowActions: [
        {
          label: "Cancel",
          icon: "stop",
          action: cancelQuery,
          input: { queryId: "id" },
          when: { field: "canCancel", equals: true },
        },
      ],
    }),
  ],
});

export const queryDetailPage = definePage({
  path: "/queries/:queryId",
  render: ({ params }) => {
    const queryId = params.queryId ?? "";
    const detail = queryDetail({ queryId });
    return [
      PageHeader({
        title: "Query",
        art: pageArtwork("performance"),
        variant: "detail",
        crumbs: [{ label: "Queries", link: "/queries" }],
      }),
      KeyValue({ title: "Summary", source: detail }),
      Section({
        title: "SQL",
        content: Collection({
          source: queryText({ queryId }),
          content: CodeBlock({
            label: "Statement",
            value: { field: "text" },
            language: "sql",
          }),
        }),
      }),
    ];
  },
});
