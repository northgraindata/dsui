import {
  definePage,
  KeyValue,
  Link,
  PageHeader,
  pageArtwork,
  QueryEditor,
  Resource,
  SqlWorkbench,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { runLua, runSql } from "./actions.js";
import {
  eventTypesPage,
  kpi,
  overview,
  reportDetails,
  reportRows,
  reportsPage,
  retention,
  VARIANTS,
  workbenchSchema,
} from "./resources.js";

const overviewPage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Overview", art: pageArtwork("home") }),
    KeyValue({ title: "Project", source: overview() }),
    Link({ label: "Open saved reports", href: "/reports" }),
  ],
});

const catalogPage = definePage({
  path: "/catalog",
  render: () => [
    PageHeader({ title: "Catalog", art: pageArtwork("tables") }),
    Table({
      source: eventTypesPage({}),
      variant: "records",
      noun: "event type",
      paged: {
        search: "Search event types",
        filters: [{ param: "type", label: "All data types", options: [] }],
      },
      columns: [
        {
          id: "name",
          label: "Event type",
          strong: true,
          mono: true,
          width: "minmax(220px, 1fr)",
        },
        { id: "type", label: "Data type", width: "140px" },
        { id: "category", label: "Category", width: "140px" },
        {
          id: "description",
          label: "Description",
          width: "minmax(220px, 2fr)",
        },
      ],
      rowActions: [
        {
          label: "Query",
          icon: "play",
          link: { path: "/sql", params: { sql: "sql" } },
        },
      ],
    }),
  ],
});

const sqlPage = definePage({
  path: "/sql",
  render: ({ query }) => [
    PageHeader({ title: "SQL", art: pageArtwork("query") }),
    SqlWorkbench({
      schema: workbenchSchema(),
      run: runSql,
      initialSql:
        query.get("sql") ??
        "SELECT count(DISTINCT user_id) AS users\nFROM events",
      preferInitialSql: query.has("sql"),
    }),
  ],
});

const LUA_START = `partial = { users = 0 }
output = {}

function process_user(user, events)
  partial.users = partial.users + 1
end

function reduce(partials)
  output.users = 0
  for _, p in ipairs(partials) do
    output.users = output.users + p.users
  end
end`;

const luaPage = definePage({
  path: "/lua",
  render: () => [
    PageHeader({
      title: "Lua",
      description: "A script that reads each user's events in order.",
      art: pageArtwork("automation"),
    }),
    QueryEditor({ language: "lua", value: LUA_START, action: runLua }),
  ],
});

const reportsListPage = definePage({
  path: "/reports",
  render: () => [
    PageHeader({ title: "Reports", art: pageArtwork("dashboards") }),
    Table({
      source: reportsPage({}),
      variant: "records",
      noun: "report",
      paged: {
        search: "Search reports",
        filters: [
          {
            param: "variant",
            label: "All kinds",
            options: Object.entries(VARIANTS).map(([value, label]) => ({
              value,
              label,
            })),
          },
        ],
      },
      columns: [
        { id: "name", label: "Report", strong: true },
        { id: "kind", label: "Kind", width: "140px" },
      ],
      rowLink: { path: "/reports/:id", params: { id: "id" } },
    }),
  ],
});

const WINDOWS = [
  { label: "Saved window", days: 0 },
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 90 days", days: 90 },
];

const reportPage = definePage({
  path: "/reports/:id",
  render: ({ params, query }) => {
    const asked = query.get("days");
    const days = Number(asked) || 0;
    const path = `/reports/${encodeURIComponent(params.id)}`;
    return [
      Resource({
        source: reportDetails({ id: params.id }),
        content: [
          PageHeader({
            title: { field: "name" },
            description: { field: "description" },
            meta: { field: "kind" },
            art: pageArtwork("dashboards"),
            crumbs: [{ label: "Reports", link: "/reports" }],
          }),
        ],
      }),
      // A report costs a query, so it runs only when asked.
      ...WINDOWS.map((window) =>
        Link({
          label: `Run: ${window.label}`,
          href: `${path}?days=${window.days}`,
        }),
      ),
      ...(asked === null
        ? []
        : [Table({ source: reportRows({ id: params.id, days }) })]),
    ];
  },
});

const PERIODS = ["daily", "weekly", "monthly"] as const;

const analyticsPage = definePage({
  path: "/analytics",
  render: () => [
    PageHeader({ title: "Analytics", art: pageArtwork("performance") }),
    Tabs({
      items: [
        ...PERIODS.map((period) => ({
          label: `KPI ${period}`,
          content: Table({ source: kpi({ period }) }),
        })),
        { label: "Retention", content: Table({ source: retention() }) },
      ],
    }),
  ],
});

export const pages = [
  overviewPage,
  catalogPage,
  sqlPage,
  luaPage,
  reportsListPage,
  reportPage,
  analyticsPage,
];
