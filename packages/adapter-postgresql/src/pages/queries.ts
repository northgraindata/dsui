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
import { cancelQuery, terminateSession } from "../actions/cancel-query.js";
import {
  sessionBlockers,
  sessionDetail,
  sessionsPage,
  sessionWaiting,
  statementDetail,
  statementsPage,
} from "../resources/activity.js";

export const queriesPage = definePage({
  path: "/queries",
  render: () => [
    PageHeader({ title: "Queries", art: pageArtwork("performance") }),
    Tabs({
      items: [
        {
          label: "Sessions",
          content: Table({
            source: sessionsPage({}),
            variant: "records",
            noun: "session",
            rowStatus: { label: "stateLabel", tone: "stateTone" },
            columns: [
              {
                id: "queryLine",
                label: "Statement",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(260px, 1fr)",
              },
              {
                id: "stateLabel",
                label: "State",
                detail: { field: "waitDetail" },
                width: "190px",
              },
              {
                id: "runningFor",
                label: "Running for",
                format: "duration",
                width: "90px",
              },
            ],
            paged: {
              search: "Search statement, PID, app or user",
              filters: [
                {
                  param: "state",
                  label: "Any state",
                  options: [
                    { label: "Active", value: "active" },
                    {
                      label: "Idle in transaction",
                      value: "idle in transaction",
                    },
                    { label: "Waiting for a lock", value: "blocked" },
                    { label: "Idle", value: "idle" },
                  ],
                },
                { param: "user", label: "All users", options: [] },
                { param: "database", label: "All databases", options: [] },
              ],
              pageSize: 25,
            },
            rowLink: {
              path: "/queries/sessions/:pid",
              params: { pid: "pid" },
            },
            rowActions: [
              {
                label: "Cancel query",
                icon: "close",
                action: cancelQuery,
                input: { pid: "pid" },
                when: { field: "canCancel", equals: true },
                confirmation: {
                  title: "Cancel query on PID {pid}?",
                  description:
                    "Runs pg_cancel_backend, asking PostgreSQL to stop the current statement.",
                  confirmLabel: "Cancel query",
                },
              },
              {
                label: "Terminate session",
                icon: "trash",
                variant: "danger",
                action: terminateSession,
                input: { pid: "pid" },
                confirmation: {
                  title: "Terminate session PID {pid}?",
                  description:
                    "Runs pg_terminate_backend, closing the connection and rolling back any open transaction.",
                  confirmLabel: "Terminate",
                },
              },
            ],
          }),
        },
        {
          label: "Statements",
          content: Table({
            source: statementsPage({}),
            variant: "records",
            noun: "statement",
            columns: [
              {
                id: "queryLine",
                label: "Statement",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(260px, 1fr)",
              },
              {
                id: "totalTime",
                label: "Total time",
                sort: "total",
                width: "100px",
              },
              { id: "meanTime", label: "Mean", sort: "mean", width: "90px" },
              { id: "cacheHit", label: "Cache hit", width: "90px" },
              { id: "tempSpilled", label: "Temp spilled", width: "100px" },
            ],
            paged: {
              search: "Search SQL text",
              filters: [
                {
                  param: "sort",
                  label: "Total time",
                  options: [
                    { label: "Total time", value: "total" },
                    { label: "Mean time", value: "mean" },
                    { label: "Calls", value: "calls" },
                  ],
                },
              ],
              pageSize: 25,
            },
            rowLink: {
              path: "/queries/statements/:id",
              params: { id: "id" },
            },
          }),
        },
      ],
    }),
  ],
});

export const sessionDetailPage = definePage({
  path: "/queries/sessions/:pid",
  render: ({ params }) => [
    Resource({
      source: sessionDetail({ pid: Number(params.pid) }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("performance"),
          crumbs: [{ label: "Queries", link: "/queries" }],
          facts: { field: "facts" },
          actions: [
            Button({
              label: "Cancel query",
              icon: "close",
              variant: "secondary",
              action: cancelQuery({ pid: Number(params.pid) }),
              confirmation: {
                title: `Cancel query on PID ${params.pid}?`,
                description:
                  "Runs pg_cancel_backend, asking PostgreSQL to stop the current statement.",
                confirmLabel: "Cancel query",
              },
            }),
            Button({
              label: "Terminate",
              icon: "trash",
              variant: "danger",
              action: terminateSession({ pid: Number(params.pid) }),
              confirmation: {
                title: `Terminate session PID ${params.pid}?`,
                description:
                  "Runs pg_terminate_backend, closing the connection and rolling back any open transaction.",
                confirmLabel: "Terminate",
              },
            }),
          ],
        }),
        StatTiles({ field: "tiles" }),
        CodeBlock({
          label: "Statement",
          value: { field: "query" },
          language: "sql",
        }),
        Collection({
          source: sessionBlockers({ pid: Number(params.pid) }),
          content: Table({
            title: "Blocked by",
            variant: "records",
            columns: [
              {
                id: "queryLine",
                label: "Statement",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(240px, 1fr)",
              },
              {
                id: "runningFor",
                label: "Running for",
                format: "duration",
                width: "90px",
              },
            ],
            rowLink: { path: "/queries/sessions/:pid", params: { pid: "pid" } },
          }),
        }),
        Collection({
          source: sessionWaiting({ pid: Number(params.pid) }),
          content: Table({
            title: "Waiting behind it",
            variant: "records",
            columns: [
              {
                id: "queryLine",
                label: "Statement",
                mono: true,
                strong: true,
                detail: { field: "meta" },
                width: "minmax(240px, 1fr)",
              },
              {
                id: "runningFor",
                label: "Running for",
                format: "duration",
                width: "90px",
              },
            ],
            rowLink: { path: "/queries/sessions/:pid", params: { pid: "pid" } },
          }),
        }),
      ],
    }),
  ],
});

export const statementDetailPage = definePage({
  path: "/queries/statements/:id",
  render: ({ params }) => [
    Resource({
      source: statementDetail({ id: params.id }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("performance"),
          crumbs: [
            { label: "Queries", link: "/queries" },
            { label: "Statements", link: "/queries?tab=statements" },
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
          label: "Statement",
          value: { field: "query" },
          language: "sql",
        }),
      ],
    }),
  ],
});
