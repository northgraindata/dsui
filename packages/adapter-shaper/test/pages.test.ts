import { describe, expect, test } from "bun:test";
import {
  FRAME_SANDBOX,
  frameDocument,
} from "../src/components/frame-document.js";
import { scheduleOf } from "../src/components/schedule.js";
import type { ShaperApp } from "../src/context.js";
import { folderOf } from "../src/pages/lists.js";
import {
  dashboardPage,
  failuresOf,
  folderPaths,
  taskPage,
} from "../src/resources/lists.js";
import { workbenchSchema } from "../src/resources/schema-tree.js";

const app = (
  over: Partial<ShaperApp> & Pick<ShaperApp, "id" | "type">,
): ShaperApp => ({
  name: over.id,
  path: "/",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
  ...over,
});

const APPS = [
  app({ id: "f1", type: "_folder", name: "sales", path: "/" }),
  // A folder left behind by a move stays listed, though empty.
  app({ id: "f2", type: "_folder", name: "old", path: "/sales/" }),
  app({ id: "root", type: "dashboard", visibility: "public" }),
  app({ id: "eu", type: "dashboard", path: "/sales/" }),
  app({
    id: "ok",
    type: "task",
    taskInfo: {
      lastRunAt: "2026-01-02T00:00:00Z",
      lastRunSuccess: true,
      nextRunAt: "2026-01-04T00:00:00Z",
    },
  }),
  app({
    id: "broken",
    type: "task",
    content: "-- nightly\nSELECT 1;",
    taskInfo: {
      lastRunAt: "2026-01-03T00:00:00Z",
      lastRunSuccess: false,
    },
  }),
  app({ id: "idle", type: "task" }),
];

const list = { limit: 25, offset: 0, search: "", folder: "/", sharing: "" };

describe("dashboard list", () => {
  test("shows one folder with its subfolders first", () => {
    const page = dashboardPage(APPS, list);
    expect(page.items.map((row) => [row.kind, row.name, row.held])).toEqual([
      ["folder", "sales", "1 dashboard"],
      ["dashboard", "root", ""],
    ]);
    expect(page.items[0]?.href).toBe("/dashboards?folder=%2Fsales%2F");
  });

  test("keeps an empty folder", () => {
    expect(folderPaths(APPS)).toEqual(["/sales/", "/sales/old/"]);
    const page = dashboardPage(APPS, { ...list, folder: "/sales/" });
    expect(page.items[0]).toMatchObject({ name: "old", held: "empty" });
    expect(page.trail?.map((step) => step.label)).toEqual([
      "All folders",
      "sales",
    ]);
  });

  test("looks in every folder when searched or filtered", () => {
    const page = dashboardPage(APPS, { ...list, search: "eu" });
    expect(page.items).toMatchObject([{ name: "eu", location: "/sales/" }]);
    expect(
      dashboardPage(APPS, { ...list, sharing: "public" }).items,
    ).toHaveLength(1);
    expect(page.counts?.sharing).toEqual({
      "": 2,
      public: 1,
      "password-protected": 0,
      private: 1,
    });
  });

  test("reads the folder from the page's query", () => {
    expect(folderOf(new URLSearchParams("folder=sales"))).toBe("/sales/");
    expect(folderOf(new URLSearchParams())).toBe("/");
  });
});

describe("tasks", () => {
  const all = { limit: 25, offset: 0, search: "", state: "", folder: "" };

  test("lists failures first, then the soonest run", () => {
    expect(taskPage(APPS, all).items.map((row) => row.id)).toEqual([
      "broken",
      "ok",
      "idle",
    ]);
  });

  test("counts each state", () => {
    expect(taskPage(APPS, all).counts.state).toEqual({
      "": 3,
      failed: 1,
      scheduled: 1,
      never: 1,
    });
  });

  test("shows a failure with its SQL, and no invented error", () => {
    const failing = failuresOf(APPS);
    expect(failing.total).toBe(1);
    expect(failing.items[0]).toMatchObject({
      cause: "SELECT 1;",
      detail: "/",
      history: [],
    });
  });

  test("finds the schedule statement outside comments", () => {
    expect(
      scheduleOf("-- not ::SCHEDULE\nSELECT 1;\nSELECT now()::SCHEDULE;"),
    ).toBe("SELECT now()::SCHEDULE");
    expect(scheduleOf("SELECT ';';")).toBeUndefined();
  });
});

describe("SQL page schema", () => {
  test("qualifies only what a statement needs", () => {
    const schema = workbenchSchema([
      {
        name: "shaper",
        schemas: ["main", "My Data"].map((name) => ({
          name,
          enums: [],
          relations: [{ name: "orders", kind: "table", columns: [] }],
        })),
      },
    ]);
    expect(schema.relations.map((item) => item.qualified)).toEqual([
      "orders",
      '"My Data".orders',
    ]);
  });
});

describe("embed frame", () => {
  const options = {
    baseUrl: "https://shaper.example/bi",
    dashboardId: "</script><script>alert(1)</script>",
    channel: "c1",
    variables: {},
    colors: {
      background: "#060b16",
      surface: "#080e1b",
      raised: "#0c1323",
      border: "#172134",
      text: "#f0f3fc",
      textSecondary: "red;}body{display:none",
      accent: "#2870ff",
    },
  };

  test("never shares DSUI's origin", () => {
    expect(FRAME_SANDBOX).not.toContain("allow-same-origin");
    expect(FRAME_SANDBOX).not.toContain("allow-top-navigation");
  });

  test("keeps data from becoming markup or CSS", () => {
    const html = frameDocument(options);
    expect(html).not.toContain("<script>alert(1)");
    expect(html).not.toContain("display:none");
    expect(html).toContain('src="https://shaper.example/bi/embed/shaper.js"');
  });

  test("refuses an address that is not a web address", () => {
    expect(() =>
      frameDocument({ ...options, baseUrl: "javascript:alert(1)" }),
    ).toThrow();
  });
});
