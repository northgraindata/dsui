import {
  definePage,
  PageHeader,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { art } from "../art.js";
import { activity } from "../resources/activity.js";

/** The event log, whole or for one DAG. */
export const activityTable = (dagId?: string) =>
  Table({
    source: activity(dagId ? { dagId } : {}),
    variant: "records",
    noun: "event",
    groupByDay: "timestamp",
    paged: {
      search: dagId ? "Search task" : "Search DAG or task",
      filters: [
        {
          param: "who",
          label: "Everything",
          style: "segments",
          options: [
            { label: "By people", value: "people" },
            { label: "By Airflow", value: "airflow" },
          ],
        },
        { param: "event", label: "All events", options: [] },
        { param: "user", label: "All users", options: [] },
        {
          param: "range",
          label: "Any time",
          options: [
            { label: "Last 24 hours", value: "24h" },
            { label: "Last 7 days", value: "7d" },
          ],
        },
      ],
    },
    columns: [
      { id: "timestamp", label: "Time", format: "time", width: "56px" },
      {
        id: "owner",
        label: "Who",
        avatar: "initials",
        pick: "user",
        width: "minmax(110px, 140px)",
      },
      {
        id: "event",
        label: "Event",
        dot: "tone",
        pick: "event",
        mono: true,
        width: "minmax(170px, 1fr)",
      },
      ...(dagId
        ? []
        : [
            {
              id: "dagId",
              label: "DAG",
              link: { path: "/dags/:dagId", params: { dagId: "dagId" } },
              width: "minmax(170px, 1.2fr)",
            },
          ]),
      { id: "taskId", label: "Task", width: "minmax(120px, 180px)" },
    ],
  });

export const activityPage = definePage({
  path: "/event-logs",
  render: () => [
    PageHeader({ title: "Activity", art: art.activity }),
    activityTable(),
  ],
});
