import {
  Button,
  Callout,
  Chart,
  CodeBlock,
  Collection,
  definePage,
  PageHeader,
  pageArtwork,
  Section,
  StatTiles,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { cancelQuery } from "../actions.js";
import { queryGroups, slotLoad } from "../resources/project.js";
import {
  queriesPage as queriesList,
  queryRuns,
  queryStages,
  queryText,
  queryTiles,
} from "../resources.js";

const runs = (show: string) =>
  Table({
    source: queriesList({}),
    variant: "records",
    noun: "query",
    paged: {
      stacked: true,
      search: "Search query text or job ID",
      initial: show ? { show } : {},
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
        { param: "source", label: "Any source", options: [] },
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
        detail: { field: "source" },
        width: "180px",
      },
      { id: "duration", label: "Duration", width: "90px" },
      {
        id: "billed",
        label: "Billed",
        detail: { field: "cost" },
        width: "100px",
      },
    ],
    rowLink: { path: "/queries/:jobId", params: { jobId: "id" } },
    rowActions: [
      {
        label: "Cancel",
        icon: "stop",
        action: cancelQuery,
        input: { jobId: "id" },
        when: { field: "canCancel", equals: true },
      },
    ],
  });

export const queriesPage = definePage({
  path: "/queries",
  render: ({ query }) => [
    PageHeader({ title: "Queries", art: pageArtwork("performance") }),
    Tabs({
      items: [
        { label: "Each run", content: runs(query.get("show") ?? "") },
        {
          label: "Grouped",
          content: Table({
            source: queryGroups({}),
            variant: "records",
            noun: "query",
            columns: [
              {
                id: "sql",
                label: "Query",
                mono: true,
                width: "minmax(280px, 1fr)",
              },
              { id: "runs", label: "Runs", width: "70px" },
              { id: "average", label: "Average", width: "100px" },
              { id: "slot", label: "Slot time", width: "110px" },
              {
                id: "billed",
                label: "Billed",
                detail: { field: "cost" },
                width: "110px",
              },
            ],
            rowLink: { path: "/queries/:jobId", params: { jobId: "id" } },
          }),
        },
        {
          label: "Slot load",
          content: Section({
            title: "Slots used, last 24 hours",
            content: Chart({
              source: slotLoad({}),
              kind: "area",
              label: "Slots",
              windows: [{ label: "24h", secs: 86_400 }],
            }),
          }),
        },
      ],
    }),
  ],
});

export const queryPage = definePage({
  path: "/queries/:jobId",
  render: ({ params }) => {
    const jobId = params.jobId ?? "";
    return [
      PageHeader({
        title: "Query",
        art: pageArtwork("performance"),
        variant: "detail",
        crumbs: [{ label: "Queries", link: "/queries" }],
      }),
      Collection({
        source: queryText({ jobId }),
        content: Collection({
          field: "notes",
          content: Callout({
            title: { field: "title" },
            message: { field: "message" },
            tone: "warning",
          }),
        }),
      }),
      Collection({
        source: queryTiles({ jobId }),
        content: StatTiles({ field: "tiles" }),
      }),
      Section({
        title: "Runs of this query, seconds",
        content: Chart({
          source: queryRuns({ jobId }),
          label: "Seconds",
          windows: [{ label: "7d", secs: 7 * 86_400 }],
        }),
      }),
      Collection({
        source: queryText({ jobId }),
        content: [
          Button({ label: "Open in SQL", link: { field: "open" } }),
          CodeBlock({
            label: "Query",
            value: { field: "text" },
            language: "sql",
          }),
        ],
      }),
      Section({
        title: "Stages",
        content: Table({
          source: queryStages({ jobId }),
          columns: [
            { id: "name", label: "Stage" },
            { id: "read", label: "Records read" },
            { id: "written", label: "Records written" },
            { id: "slotTime", label: "Slot time" },
            { id: "spilled", label: "Spilled to disk" },
          ],
        }),
      }),
    ];
  },
});
