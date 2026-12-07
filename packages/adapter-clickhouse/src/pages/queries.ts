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
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { cancelQuery } from "../actions.js";
import {
  executionDetail,
  executionsPage,
  patternDetail,
  patternsPage,
  processesPage,
} from "../resources/queries.js";

export const queriesPage = definePage({
  path: "/queries",
  render: () => [
    PageHeader({ title: "Queries", art: pageArtwork("performance") }),
    Tabs({
      items: [
        {
          label: "All",
          content: Table({
            source: executionsPage({}),
            variant: "records",
            noun: "query",
            rowStatus: { label: "stateLabel", tone: "stateTone" },
            columns: [
              {
                id: "at",
                label: "Started",
                format: "datetime",
                width: "130px",
              },
              {
                id: "queryLine",
                label: "Query",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(260px, 1fr)",
              },
              { id: "user", label: "User", width: "110px" },
              { id: "durationLabel", label: "Duration", width: "90px" },
              {
                id: "readLabel",
                label: "Read",
                detail: { field: "readDetail" },
                width: "110px",
              },
              { id: "memoryLabel", label: "Memory", width: "90px" },
            ],
            paged: {
              search: "Search query text or ID",
              filters: [{ param: "user", label: "Any user", options: [] }],
              pageSize: 25,
            },
            rowLink: {
              path: "/queries/:id",
              params: { id: "id" },
            },
          }),
        },
        {
          label: "Running",
          content: Table({
            source: processesPage({}),
            variant: "records",
            noun: "query",
            columns: [
              {
                id: "queryLine",
                label: "Query",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(260px, 1fr)",
              },
              { id: "memoryLabel", label: "Memory", width: "90px" },
              {
                id: "elapsed",
                label: "Elapsed",
                format: "duration",
                width: "90px",
              },
            ],
            paged: {
              search: "Search running queries or ID",
              filters: [{ param: "user", label: "Any user", options: [] }],
              pageSize: 25,
            },
            rowLink: {
              path: "/queries/:id",
              params: { id: "queryId" },
            },
            rowActions: [
              {
                label: "Kill query",
                icon: "close",
                variant: "danger",
                action: cancelQuery,
                input: { queryId: "queryId" },
                confirmation: {
                  title: "Kill query {queryId}?",
                  description: "Runs KILL QUERY WHERE query_id = ...",
                  confirmLabel: "Kill query",
                },
              },
            ],
          }),
        },
        {
          label: "Failed",
          content: Table({
            source: executionsPage({ state: "failed" }),
            variant: "records",
            noun: "query",
            rowStatus: { label: "stateLabel", tone: "stateTone" },
            columns: [
              {
                id: "at",
                label: "Started",
                format: "datetime",
                width: "130px",
              },
              {
                id: "queryLine",
                label: "Query",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(260px, 1fr)",
              },
              { id: "user", label: "User", width: "110px" },
              { id: "durationLabel", label: "Duration", width: "90px" },
              {
                id: "readLabel",
                label: "Read",
                detail: { field: "readDetail" },
                width: "110px",
              },
              { id: "memoryLabel", label: "Memory", width: "90px" },
            ],
            paged: {
              search: "Search failed queries or ID",
              filters: [{ param: "user", label: "Any user", options: [] }],
              pageSize: 25,
            },
            rowLink: {
              path: "/queries/:id",
              params: { id: "id" },
            },
          }),
        },
        {
          label: "Grouped",
          content: Table({
            source: patternsPage({}),
            variant: "records",
            noun: "pattern",
            columns: [
              {
                id: "queryLine",
                label: "Query, last 24 hours",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(260px, 1fr)",
              },
              { id: "runsLabel", label: "Runs", width: "80px" },
              { id: "p50Label", label: "p50", width: "80px" },
              { id: "p95Label", label: "p95", width: "80px" },
              { id: "metricLabel", label: "Total", width: "90px" },
            ],
            paged: {
              search: "Search query text",
              filters: [
                { param: "user", label: "Any user", options: [] },
                { param: "kind", label: "Any kind", options: [] },
                {
                  param: "sort",
                  label: "Total time",
                  style: "segments",
                  options: [
                    { label: "p95", value: "p95" },
                    { label: "Data read", value: "read" },
                    { label: "Peak memory", value: "memory" },
                  ],
                },
              ],
              pageSize: 25,
            },
            rowLink: {
              path: "/queries/patterns/:hash",
              params: { hash: "hash" },
            },
          }),
        },
      ],
    }),
  ],
});

export const patternDetailPage = definePage({
  path: "/queries/patterns/:hash",
  render: ({ params }) => [
    Resource({
      source: patternDetail({ hash: params.hash }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("performance"),
          crumbs: [
            { label: "Queries", link: "/queries" },
            { label: "Patterns", link: "/queries?tab=patterns" },
          ],
          actions: Button({
            label: "Open in SQL",
            icon: "terminal",
            variant: "secondary",
            link: { field: "sqlPath" },
          }),
        }),
        StatTiles({ field: "tiles" }),
        CodeBlock({
          label: "Sample query",
          value: { field: "query" },
          language: "sql",
        }),
      ],
    }),
  ],
});

export const executionDetailPage = definePage({
  path: "/queries/:id",
  render: ({ params }) => [
    Resource({
      source: executionDetail({ id: params.id }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("performance"),
          crumbs: [{ label: "Queries", link: "/queries" }],
          actions: Button({
            label: "Open in SQL",
            icon: "terminal",
            variant: "secondary",
            link: { field: "sqlPath" },
          }),
        }),
        StatTiles({ field: "tiles" }),
        CodeBlock({
          label: "Query",
          value: { field: "query" },
          language: "sql",
        }),
        Collection({
          field: "exceptions",
          content: CodeBlock({
            label: "Exception",
            value: { field: "text" },
            language: "log",
          }),
        }),
      ],
    }),
  ],
});
