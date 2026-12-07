/**
 * Browser entry for the Shaper adapter.
 *
 * DSUI injects its single shared React instance, so this file only maps
 * component ids to implementations. The keys must match the `id` of each
 * `defineComponent` that declares a `path`.
 */
import DashboardEditor from "./components/dashboard-editor";
import DashboardView from "./components/dashboard-view";
import TaskView from "./components/task-view";

export function createComponents(React: typeof import("react")) {
  const component = (view: unknown) => (props: Record<string, unknown>) =>
    React.createElement(view as never, props as never);
  return {
    "shaper/dashboard": component(DashboardView),
    "shaper/dashboard-editor": component(DashboardEditor),
    "shaper/task": component(TaskView),
  };
}
