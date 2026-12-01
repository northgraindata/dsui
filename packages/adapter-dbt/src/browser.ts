/**
 * Browser entry for the dbt adapter.
 *
 * DSUI injects its single shared React instance, so this file only maps
 * component ids to implementations. The keys must match the `id` of each
 * `defineComponent` that declares a `path`; the build fails when one is
 * missing, so a component can never silently stop rendering.
 */
import CatalogPage from "./components/catalog-view";
import DocsView from "./components/docs-view";
import DownloadButton from "./components/download-button";
import OverviewView from "./components/overview-view";
import Resource from "./components/resource-view";
import RunActions from "./components/run-actions";
import RunControls from "./components/run-controls";
import RunTimeline from "./components/run-timeline-view";

export function createComponents(React: typeof import("react")) {
  const component = (view: unknown) => (props: Record<string, unknown>) =>
    React.createElement(view as never, props as never);
  return {
    "dbt/catalog": component(CatalogPage),
    "dbt/docs": component(DocsView),
    "dbt/download": component(DownloadButton),
    "dbt/overview": component(OverviewView),
    "dbt/resource": component(Resource),
    "dbt/run-actions": component(RunActions),
    "dbt/run-controls": component(RunControls),
    "dbt/run-timeline": component(RunTimeline),
  };
}
