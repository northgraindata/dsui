import {
  Button,
  CodeBlock,
  Collection,
  definePage,
  Form,
  PageHeader,
  pageArtwork,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import {
  loadData,
  loadInput,
  pauseSchedule,
  resumeSchedule,
  runSchedule,
} from "../pipeline-actions.js";
import {
  loadJobs,
  scheduleDetail,
  scheduleList,
  scheduleRuns,
} from "../resources/pipelines.js";

const rowActions = [
  {
    label: "Run now",
    icon: "play",
    action: runSchedule,
    input: { id: "id" },
  },
  {
    label: "Pause",
    icon: "pause",
    action: pauseSchedule,
    input: { id: "id" },
    when: { field: "paused", equals: false },
  },
  {
    label: "Resume",
    icon: "play",
    action: resumeSchedule,
    input: { id: "id" },
    when: { field: "paused", equals: true },
  },
];

export const pipelinesPage = definePage({
  path: "/pipelines",
  render: () => [
    PageHeader({
      title: "Pipelines",
      art: pageArtwork("lineage"),
      actions: Button({
        label: "Load data",
        variant: "primary",
        dialog: {
          title: "Load data from Cloud Storage",
          content: Form({
            schema: loadInput,
            onSubmit: loadData,
            submitLabel: "Load",
          }),
        },
      }),
    }),
    Tabs({
      items: [
        {
          label: "Schedules",
          content: Table({
            source: scheduleList({}),
            variant: "records",
            noun: "schedule",
            rowStatus: { label: "status", tone: "tone" },
            columns: [
              {
                id: "name",
                label: "Name",
                strong: true,
                detail: { field: "detail" },
                width: "minmax(240px, 1fr)",
              },
              {
                id: "kind",
                label: "Type",
                detail: { field: "into" },
                width: "170px",
              },
              { id: "schedule", label: "Schedule", width: "160px" },
              {
                id: "history",
                label: "Recent runs",
                format: "history",
                width: "150px",
              },
              {
                id: "next",
                label: "Next run",
                format: "datetime",
                width: "140px",
              },
            ],
            rowLink: { path: "/pipelines/:id", params: { id: "id" } },
            rowActions,
          }),
        },
        {
          label: "Load jobs",
          content: Table({
            source: loadJobs({}),
            variant: "records",
            noun: "load",
            rowStatus: { label: "status", tone: "tone" },
            columns: [
              {
                id: "at",
                label: "Loaded",
                format: "datetime",
                width: "140px",
              },
              {
                id: "source",
                label: "Source",
                mono: true,
                detail: { field: "detail" },
                width: "minmax(260px, 1fr)",
              },
              { id: "into", label: "Into", width: "220px" },
              { id: "read", label: "Read", width: "100px" },
            ],
          }),
        },
      ],
    }),
  ],
});

export const schedulePage = definePage({
  path: "/pipelines/:id",
  render: ({ params }) => {
    const id = params.id ?? "";
    return [
      Collection({
        source: scheduleDetail({ id }),
        content: PageHeader({
          title: { field: "name" },
          facts: { field: "facts" },
          art: pageArtwork("lineage"),
          variant: "detail",
          crumbs: [{ label: "Pipelines", link: "/pipelines" }],
          actions: Button({
            label: "Run now",
            variant: "primary",
            action: runSchedule({ id }),
          }),
        }),
      }),
      Tabs({
        items: [
          {
            label: "Runs",
            content: Table({
              source: scheduleRuns({ id }),
              variant: "records",
              noun: "run",
              rowStatus: { label: "status", tone: "tone" },
              columns: [
                {
                  id: "at",
                  label: "Run",
                  format: "datetime",
                  width: "160px",
                },
                {
                  id: "status",
                  label: "State",
                  detail: { field: "error" },
                  width: "minmax(220px, 1fr)",
                },
                { id: "duration", label: "Duration", width: "110px" },
              ],
            }),
          },
          {
            label: "Query",
            content: Collection({
              source: scheduleDetail({ id }),
              content: CodeBlock({
                label: "Statement",
                value: { field: "query" },
                language: "sql",
              }),
            }),
          },
        ],
      }),
    ];
  },
});
