/* Invented dashboards and tasks for the gallery, shaped like Shaper's own. */
import { defineFixtures, type Shape } from "../../ui-fixtures/src";
import type { ShaperApp } from "../src/context";
import { dashboardPage, failuresOf, taskPage } from "../src/resources/lists";
import { workbenchSchema } from "../src/resources/schema-tree";

const LONG =
  "_with_an_unusually_long_identifier_that_never_offers_a_natural_wrapping_point";
const NAMES = [
  "Orders",
  "Revenue by channel",
  "Customer health",
  "Ad spend",
  "Stock levels",
  "Refunds",
];
const TASKS = [
  "sync-ad-spend",
  "refresh-orders",
  "export-ledger",
  "prune-sessions",
];
const FOLDERS = ["/", "/", "/sales/", "/finance/"];

const at = (day: number, hour: number) =>
  new Date(Date.UTC(2026, 0, day, hour, 15, 7)).toISOString();

const TASK_SQL = `SELECT date_trunc('day', now() + INTERVAL '1 day')::TIMESTAMP::SCHEDULE;

CREATE OR REPLACE TABLE ad_spend AS
SELECT * FROM read_csv('s3://exports/ad_spend/*.csv');`;

function apps({ rows, longText }: Shape): ShaperApp[] {
  const stretch = longText ? LONG : "";
  const dashboards = Array.from({ length: rows }, (_, index) => ({
    id: index ? `d${index}` : "revenue",
    type: "dashboard" as const,
    path: FOLDERS[index % FOLDERS.length] as string,
    name: `${NAMES[index % NAMES.length]}${index >= NAMES.length ? ` ${index}` : ""}${stretch}`,
    content: "SELECT 'Total'::LABEL;\nSELECT count(*) FROM orders;\n",
    createdAt: at(1, 9),
    updatedAt: at((index % 14) + 1, index % 12),
    updatedBy: "analytics",
    visibility: (["private", "public", "password-protected"] as const)[
      index % 3
    ],
  }));
  const tasks = Array.from({ length: rows }, (_, index) => ({
    id: index ? `t${index}` : "task",
    type: "task" as const,
    path: FOLDERS[index % FOLDERS.length] as string,
    name: `${TASKS[index % TASKS.length]}${index >= TASKS.length ? `-${index}` : ""}${stretch}`,
    content: TASK_SQL,
    createdAt: at(1, 9),
    updatedAt: at(3, 10),
    updatedBy: "analytics",
    taskInfo: {
      ...(index % 4 === 3
        ? {}
        : {
            lastRunAt: at(14, index % 12),
            lastRunSuccess: index % 4 !== 0,
            lastRunDuration: 900 + index * 431,
          }),
      ...(index % 4 === 2 ? {} : { nextRunAt: at(16, index % 12) }),
    },
  }));
  return [...dashboards, ...tasks];
}

const input = { limit: 100, offset: 0, search: "" };

/** Every row, so the gallery can cut its own pages. */
const whole = <T>(read: (offset: number) => { items: T[]; total: number }) => {
  const first = read(0);
  const items = [...first.items];
  while (items.length < first.total) items.push(...read(items.length).items);
  return { ...first, items };
};

const summary = (shape: Shape, type: ShaperApp["type"]) => ({
  empty: type === "task" ? "No task is scheduled." : "No dashboards yet.",
  items: apps(shape)
    .filter((app) => app.type === type)
    .slice(0, 6)
    .map((app) => ({
      key: app.id,
      title: app.name,
      detail: app.path,
      at: app.updatedAt,
      path: `/${type}s/${app.id}`,
    })),
});

export default defineFixtures({
  params: { id: "revenue" },
  resources: {
    "dashboard-list": (shape) =>
      whole((offset) =>
        dashboardPage(apps(shape), {
          ...input,
          offset,
          folder: "/",
          sharing: "",
        }),
      ),
    "task-list": (shape) =>
      whole((offset) =>
        taskPage(apps(shape), { ...input, offset, state: "", folder: "" }),
      ),
    "home-header": ({ rows }) => [
      {
        facts: [
          { kind: "text", label: `${rows} dashboards` },
          { kind: "text", label: `${rows} tasks` },
        ],
      },
    ],
    "home-failures": (shape) => failuresOf(apps(shape)),
    "home-next": (shape) => summary(shape, "task"),
    "home-changed": (shape) => summary(shape, "dashboard"),
    // The task page reads this by id, and its fixture shows a failed run.
    app: () => ({
      id: "revenue",
      type: "task",
      name: "sync-ad-spend",
      path: "/finance/",
      content: TASK_SQL,
      updatedAt: at(3, 10),
      updatedBy: "analytics",
      visibility: "public",
      visibilityLabel: "Public",
      shaperUrl: "https://shaper.example/dashboards/revenue",
      sharedUrl: "https://shaper.example/view/revenue",
      task: {
        state: "failed",
        label: "Failed",
        tone: "unavailable",
        lastRunAt: at(14, 6),
        lastRunDurationMs: 4_210,
        nextRunAt: at(16, 0),
      },
    }),
    folders: () => ["/finance/", "/sales/"],
    "schema-tree": ({ rows, longText }) =>
      workbenchSchema([
        {
          name: "shaper",
          schemas: [
            {
              name: "main",
              enums: [],
              relations: Array.from({ length: rows }, (_, index) => ({
                name: `${["orders", "customers", "events", "ledger"][index % 4]}${index >= 4 ? `_${index}` : ""}${longText ? LONG : ""}`,
                kind: index % 4 === 3 ? ("view" as const) : ("table" as const),
                definition:
                  index % 4 === 3 ? "SELECT * FROM orders;" : undefined,
                columns: [
                  { name: "id", type: "BIGINT", nullable: false },
                  { name: "created_at", type: "TIMESTAMP", nullable: true },
                ],
              })),
            },
          ],
        },
      ]),
  },
  actions: {
    "embed-dashboard": () => ({
      baseUrl: "{gallery}/shaper-stub/",
      token: "gallery-token",
    }),
    "preview-dashboard": () => ({ id: "preview" }),
  },
});
