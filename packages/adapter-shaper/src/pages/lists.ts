import {
  Button,
  definePage,
  Form,
  PageHeader,
  Table,
  TextInput,
} from "@northgraindata/dsui-adapter-sdk";
import {
  deleteApp,
  moveDashboard,
  moveDashboardInput,
} from "../actions/apps.js";
import { art } from "../art.js";
import { dashboardList, taskList } from "../resources/lists.js";

const SHARING = ["public", "password-protected", "private"] as const;

/** A folder from the page's query, such as `/sales/`. */
export function folderOf(query: URLSearchParams): string {
  const parts = (query.get("folder") ?? "").split("/").filter(Boolean);
  return parts.length ? `/${parts.join("/")}/` : "/";
}

const chosen = (
  query: URLSearchParams,
  name: string,
  allowed: readonly string[],
): Record<string, string> => {
  const value = query.get(name) ?? "";
  return allowed.includes(value) ? { [name]: value } : {};
};

const moveForm = Form({
  schema: moveDashboardInput,
  fields: [
    TextInput({ name: "id", value: { field: "id" }, hidden: true }),
    TextInput({
      name: "path",
      label: "Folder",
      value: { field: "path" },
      hint: "A new folder is created",
    }),
  ],
  onSubmit: moveDashboard,
  submitLabel: "Move",
});

export const dashboardListPage = definePage({
  path: "/dashboards",
  render: ({ query }) => [
    PageHeader({
      title: "Dashboards",
      art: art.dashboards,
      actions: Button({
        label: "New dashboard",
        link: "/dashboards/new",
        variant: "primary",
      }),
    }),
    Table({
      source: dashboardList({ folder: folderOf(query) }),
      variant: "records",
      noun: "dashboard",
      paged: {
        search: "Search all dashboards",
        initial: chosen(query, "sharing", SHARING),
        filters: [
          {
            param: "sharing",
            label: "All",
            style: "segments",
            options: [
              { label: "Public", value: "public" },
              { label: "Password", value: "password-protected" },
              { label: "Private", value: "private" },
            ],
          },
        ],
      },
      columns: [
        {
          id: "name",
          label: "Name",
          image: { field: "image", fallback: "grid", fallbackField: "icon" },
          detail: { field: "location" },
          width: "minmax(220px, 2fr)",
        },
        {
          id: "held",
          label: "Holds",
          empty: "blank",
          width: "minmax(130px, 1fr)",
        },
        {
          id: "updatedAt",
          label: "Changed",
          format: "datetime",
          detail: { field: "updatedBy" },
          empty: "blank",
          width: "minmax(150px, 1fr)",
        },
        { id: "sharing", label: "Sharing", empty: "blank", width: "90px" },
      ],
      rowLink: { path: "/dashboards", params: {}, field: "href" },
      rowMenu: true,
      rowActions: [
        {
          label: "Edit SQL",
          icon: "edit",
          link: { path: "/dashboards/:id/edit", params: { id: "id" } },
          when: { field: "kind", equals: "dashboard" },
        },
        {
          label: "Move to folder",
          icon: "folder",
          dialog: {
            title: "Move {name}",
            description: "The folder it leaves stays, even when empty.",
            content: moveForm,
          },
          when: { field: "kind", equals: "dashboard" },
        },
        {
          label: "Delete",
          icon: "trash",
          variant: "danger",
          action: deleteApp,
          input: { id: "id", type: "type" },
          confirmation: {
            title: "Delete {name}?",
            description:
              "The dashboard is removed from Shaper, and a shared link to it stops working. This cannot be undone.",
            confirmLabel: "Delete dashboard",
          },
          when: { field: "kind", equals: "dashboard" },
        },
      ],
    }),
  ],
});

export const taskListPage = definePage({
  path: "/tasks",
  render: ({ query }) => [
    PageHeader({
      title: "Tasks",
      art: art.jobs,
      actions: Button({
        label: "New task",
        link: "/tasks/new",
        variant: "primary",
      }),
    }),
    Table({
      source: taskList({}),
      variant: "records",
      noun: "task",
      paged: {
        search: "Search tasks",
        initial: chosen(query, "state", ["failed", "never"]),
        filters: [
          {
            param: "state",
            label: "All",
            style: "segments",
            options: [
              { label: "Failing", value: "failed", tone: "unavailable" },
              { label: "Scheduled", value: "scheduled", tone: "info" },
              { label: "Never run", value: "never", tone: "muted" },
            ],
          },
          { param: "folder", label: "All folders", options: [] },
        ],
      },
      rowStatus: { label: "statusLabel", tone: "statusTone" },
      columns: [
        {
          id: "name",
          label: "Task",
          detail: { field: "folder" },
          width: "minmax(220px, 2fr)",
        },
        {
          id: "lastRunAt",
          label: "Last run",
          format: "datetime",
          empty: "lastRunEmpty",
          width: "minmax(130px, 1fr)",
        },
        { id: "took", label: "Took", width: "90px" },
        {
          id: "nextRunAt",
          label: "Next run",
          format: "datetime",
          empty: "nextRunEmpty",
          width: "minmax(130px, 1fr)",
        },
      ],
      rowLink: { path: "/tasks/:id", params: { id: "id" } },
      rowActions: [
        {
          label: "Delete",
          icon: "trash",
          variant: "danger",
          action: deleteApp,
          input: { id: "id", type: "type" },
          confirmation: {
            title: "Delete {name}?",
            description:
              "The task and its schedule are removed from Shaper. This cannot be undone.",
            confirmLabel: "Delete task",
          },
        },
      ],
    }),
  ],
});
