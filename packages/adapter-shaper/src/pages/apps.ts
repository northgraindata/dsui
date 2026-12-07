import { definePage } from "@northgraindata/dsui-adapter-sdk";
import {
  ShaperDashboard,
  ShaperDashboardEditor,
  ShaperTask,
} from "../components.js";

export const dashboardViewPage = definePage({
  path: "/dashboards/:id",
  render: ({ params }) => ShaperDashboard({ id: params.id ?? "" }),
});

export const dashboardEditPage = definePage({
  path: "/dashboards/:id/edit",
  render: ({ params }) => ShaperDashboardEditor({ id: params.id ?? "" }),
});

export const dashboardNewPage = definePage({
  path: "/dashboards/new",
  render: ({ query }) =>
    ShaperDashboardEditor({ statement: query.get("sql") ?? undefined }),
});

export const taskViewPage = definePage({
  path: "/tasks/:id",
  render: ({ params }) => ShaperTask({ id: params.id ?? "" }),
});

export const taskNewPage = definePage({
  path: "/tasks/new",
  render: () => ShaperTask({}),
});
