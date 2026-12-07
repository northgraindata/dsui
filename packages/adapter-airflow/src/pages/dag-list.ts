import {
  definePage,
  PageHeader,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { art } from "../art.js";
import { dags } from "../resources/dags.js";
import { dagActions } from "./dag-actions.js";
import { initialFilters } from "./initial-filters.js";

export const dagListPage = definePage({
  path: "/dags",
  render: ({ query }) => [
    PageHeader({ title: "DAGs", art: art.dags }),
    Table({
      source: dags({}),
      variant: "records",
      noun: "DAG",
      paged: {
        search: "Search by DAG ID",
        initial: initialFilters(query, {
          status: ["active", "paused"],
          latest: ["failed", "running"],
        }),
        filters: [
          {
            param: "status",
            label: "All",
            style: "segments",
            options: [
              { label: "Active", value: "active" },
              { label: "Paused", value: "paused" },
            ],
          },
          {
            param: "latest",
            label: "Any run",
            style: "segments",
            options: [
              { label: "Failed", value: "failed", tone: "unavailable" },
              { label: "Running", value: "running", tone: "info" },
            ],
          },
          { param: "tag", label: "All tags", options: [] },
          { param: "owner", label: "All owners", options: [] },
        ],
      },
      rowStatus: { label: "statusLabel", tone: "statusTone" },
      columns: [
        {
          id: "name",
          label: "DAG",
          sort: "name",
          tags: { field: "tags", filter: "tag" },
          width: "minmax(186px, 1fr)",
        },
        { id: "owners", label: "Owner", width: "80px" },
        {
          id: "schedule",
          label: "Schedule",
          mono: true,
          width: "minmax(88px, 94px)",
        },
        {
          id: "lastRunAt",
          label: "Last run",
          format: "datetime",
          sort: "recent",
          detail: { field: "lastRunDurationMs", format: "milliseconds" },
          width: "minmax(108px, 112px)",
        },
        {
          id: "nextRunAt",
          label: "Next run",
          format: "datetime",
          sort: "next",
          width: "minmax(100px, 108px)",
        },
        {
          id: "history",
          label: "Recent runs",
          format: "history",
          width: "151px",
        },
      ],
      rowLink: { path: "/dags/:dagId", params: { dagId: "dagId" } },
      rowActions: dagActions,
    }),
  ],
});
