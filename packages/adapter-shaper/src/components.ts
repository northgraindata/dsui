import { defineComponent } from "@northgraindata/dsui-adapter-sdk";

/** One dashboard, drawn by Shaper's embed in a sandboxed frame. */
export const ShaperDashboard = defineComponent<{ id: string }>({
  id: "shaper/dashboard",
  path: "./components/dashboard-view.tsx",
});

/** A dashboard's SQL beside a live preview; without an id, a new one. */
export const ShaperDashboardEditor = defineComponent<{
  id?: string;
  /** A statement handed over from the SQL page. */
  statement?: string;
}>({
  id: "shaper/dashboard-editor",
  path: "./components/dashboard-editor.tsx",
});

/** One task with its schedule and SQL; without an id, a new one. */
export const ShaperTask = defineComponent<{ id?: string }>({
  id: "shaper/task",
  path: "./components/task-view.tsx",
});
