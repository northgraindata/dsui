import {
  Button,
  CodeBlock,
  Collection,
  definePage,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { enableQuackLog } from "../actions/run-query.js";
import {
  quackLogPrompt,
  queryHistory,
  queryHistoryEntry,
} from "../resources/history.js";

export const activityPage = definePage({
  path: "/activity",
  render: ({ query }) => [
    PageHeader({ title: "Queries", art: pageArtwork("performance") }),
    Collection({
      source: quackLogPrompt(),
      content: Button({
        label: "Turn on server logging",
        action: enableQuackLog(),
        variant: "secondary",
        confirmation: {
          title: "Turn on the server's Quack log?",
          description:
            "This changes logging for everyone on the server and records statement text, which may contain personal data or secrets. Existing logging settings can change.",
          confirmLabel: "Turn on logging",
        },
      }),
    }),
    Table({
      source: queryHistory({}),
      variant: "records",
      noun: "query",
      columns: [
        {
          id: "startedAt",
          label: "Started",
          format: "datetime",
          seconds: true,
          dot: "statusTone",
          width: "145px",
        },
        {
          id: "sql",
          label: "Query",
          strong: true,
          mono: true,
          detail: { field: "detail", tone: "statusTone" },
          width: "minmax(260px, 1fr)",
        },
        { id: "elapsed", label: "Duration", width: "100px" },
        { id: "rows", label: "Rows", width: "80px" },
      ],
      paged: {
        search: "Search query text",
        filters: [
          {
            param: "status",
            label: "All",
            style: "segments",
            options: [],
          },
          {
            param: "source",
            label: "From DSUI",
            style: "segments",
            options: [],
          },
        ],
        stacked: true,
        ...(query.get("status") === "ERROR" ||
        query.get("status") === "SUCCESS" ||
        query.get("status") === "RUNNING"
          ? { initial: { status: query.get("status") ?? "" } }
          : {}),
        pageSize: 25,
      },
      rowLink: { path: "/", params: {}, field: "path" },
    }),
  ],
});

export const queryHistoryEntryPage = definePage({
  path: "/activity/:id",
  render: ({ params }) => [
    Resource({
      source: queryHistoryEntry({ id: params.id }),
      content: [
        PageHeader({
          title: "Query",
          art: pageArtwork("performance"),
          crumbs: [{ label: "Queries", link: "/activity" }],
          facts: { field: "facts" },
        }),
        Collection({
          field: "errors",
          content: CodeBlock({
            label: "Error",
            value: { field: "value" },
            language: "log",
          }),
        }),
        StatTiles({ field: "tiles" }),
        CodeBlock({
          label: "Statement",
          value: { field: "sql" },
          language: "sql",
          actions: Button({
            label: "Open in SQL",
            variant: "secondary",
            link: { field: "sqlPath" },
          }),
        }),
      ],
    }),
  ],
});
