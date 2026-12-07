import type { ComponentType } from "react";
import type { ComponentProps } from "../runtime";
import BadgeView from "./badge";
import ButtonView from "./button";
import CalloutView from "./callout";
import CapacityCardsView from "./capacity-cards";
import CodeBlockView from "./code-block";
import CodeExplorerView from "./code-explorer";
import CollectionView from "./collection";
import ColumnsPanelView from "./columns-panel";
import CommandBarView from "./command-bar";
import DataPreviewView from "./data-preview";
import ExpandableListView from "./expandable-list";
import FailureCardsView from "./failure-cards";
import FileImportView from "./file-import";
import FormView from "./form";
import HourlyBarsView from "./hourly-bars";
import IconView from "./icon";
import KeyValueView from "./key-value";
import CardView from "./layout/card";
import ColumnsView from "./layout/columns";
import FlexView from "./layout/flex";
import GaugeView from "./layout/gauge";
import GridView from "./layout/grid";
import MeterView from "./layout/meter";
import SectionView from "./layout/section";
import StackView from "./layout/stack";
import LineageView from "./lineage";
import LinkView from "./link";
import ListView from "./list";
import PageHeaderView from "./page-header";
import QueryEditorView from "./query-editor/query-editor";
import ResourceView from "./resource";
import ResourceTreeView from "./resource-tree";
import RunGridView from "./run-grid/run-grid";
import SelectView from "./select";
import SplitPaneView from "./split-pane";
import SqlWorkbenchView from "./sql-workbench";
import StatTilesView from "./stat-tiles";
import SummaryListView from "./summary-list";
import TableView from "./table";
import TabsView from "./tabs";
import TargetView from "./target";
import TextInputView from "./text-input";
import UsageBreakdownView from "./usage-breakdown";
import ValueView from "./value";

/**
 * Ids of the components the SDK renders itself. A node names one either as its
 * `kind` or, for browser references, as its `component`. `chart` is not listed:
 * the renderer provides it, because it owns the charting library.
 */
export const BUILTIN_COMPONENT_IDS = [
  "badge",
  "button",
  "callout",
  "card",
  "code-block",
  "code-explorer",
  "collection",
  "command-bar",
  "columns",
  "flex",
  "form",
  "gauge",
  "grid",
  "icon",
  "key-value",
  "link",
  "list",
  "meter",
  "page-header",
  "query-editor",
  "resource",
  "resource-tree",
  "run-grid",
  "summary-list",
  "sql-workbench",
  "hourly-bars",
  "failure-cards",
  "file-import",
  "data-preview",
  "expandable-list",
  "columns-panel",
  "stat-tiles",
  "lineage",
  "capacity-cards",
  "section",
  "select",
  "split-pane",
  "stack",
  "table",
  "tabs",
  "target",
  "text-input",
  "value",
  "usage-breakdown",
] as const;

export type BuiltinComponentId = (typeof BUILTIN_COMPONENT_IDS)[number];

/** Explicit, so a listed component without a view is a type error. */
export const builtinComponents: Record<
  BuiltinComponentId,
  ComponentType<ComponentProps>
> = {
  badge: BadgeView,
  button: ButtonView,
  callout: CalloutView,
  card: CardView,
  "code-block": CodeBlockView,
  "code-explorer": CodeExplorerView,
  collection: CollectionView,
  "command-bar": CommandBarView,
  columns: ColumnsView,
  flex: FlexView,
  form: FormView,
  gauge: GaugeView,
  grid: GridView,
  icon: IconView,
  "key-value": KeyValueView,
  link: LinkView,
  list: ListView,
  meter: MeterView,
  "page-header": PageHeaderView,
  "query-editor": QueryEditorView,
  resource: ResourceView,
  "resource-tree": ResourceTreeView,
  "run-grid": RunGridView,
  "summary-list": SummaryListView,
  "sql-workbench": SqlWorkbenchView,
  "hourly-bars": HourlyBarsView,
  "failure-cards": FailureCardsView,
  "file-import": FileImportView,
  "data-preview": DataPreviewView,
  "expandable-list": ExpandableListView,
  "columns-panel": ColumnsPanelView,
  "stat-tiles": StatTilesView,
  lineage: LineageView,
  "capacity-cards": CapacityCardsView,
  section: SectionView,
  select: SelectView,
  "split-pane": SplitPaneView,
  stack: StackView,
  table: TableView,
  tabs: TabsView,
  target: TargetView,
  "text-input": TextInputView,
  value: ValueView,
  "usage-breakdown": UsageBreakdownView,
};
