/* The dashboard and task lists, and what the overview shows about them. */
import {
  defineResource,
  type FailureCardsData,
  type HeaderFact,
  type Page,
  pageInput,
  poll,
  type SummaryData,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { ShaperApp, ShaperContext } from "../context.js";
import { formatDuration, plural } from "./format.js";

export const VISIBILITY_LABEL = {
  private: "Private",
  public: "Public",
  "password-protected": "Password",
} as const;

export const dashboardPath = (id: string) =>
  `/dashboards/${encodeURIComponent(id)}`;
export const taskPath = (id: string) => `/tasks/${encodeURIComponent(id)}`;
export const folderLink = (path: string) =>
  path === "/"
    ? "/dashboards"
    : `/dashboards?folder=${encodeURIComponent(path)}`;

const ofType = (apps: readonly ShaperApp[], type: ShaperApp["type"]) =>
  apps.filter((app) => app.type === type);

/** Where a folder entry itself lives: Shaper gives its parent and its name. */
const folderPathOf = (folder: ShaperApp) => `${folder.path}${folder.name}/`;

/** Every folder, including empty ones, for lists and suggestions. */
export function folderPaths(apps: readonly ShaperApp[]): string[] {
  const paths = new Set(ofType(apps, "_folder").map(folderPathOf));
  for (const app of apps) if (app.type !== "_folder") paths.add(app.path);
  paths.delete("/");
  return [...paths].sort((a, b) => a.localeCompare(b));
}

const parentOf = (path: string) => path.replace(/[^/]+\/$/, "") || "/";

function held(apps: readonly ShaperApp[], path: string): string {
  const inside = (type: ShaperApp["type"]) =>
    ofType(apps, type).filter((app) => app.path.startsWith(path)).length;
  const dashboards = inside("dashboard");
  const tasks = inside("task");
  return (
    [
      dashboards ? plural(dashboards, "dashboard") : "",
      tasks ? plural(tasks, "task") : "",
    ]
      .filter(Boolean)
      .join(" and ") || "empty"
  );
}

/** Who last changed it. Shaper names an API key only by its internal id. */
export const changedBy = (app: Pick<ShaperApp, "updatedBy">) =>
  app.updatedBy?.startsWith("api_key:")
    ? "API key"
    : (app.updatedBy ?? "").replace(/^user:/, "");

export const dashboardListInput = pageInput.extend({
  /** The folder shown, such as `/sales/`; the root is `/`. */
  folder: z.string().default("/"),
  sharing: z.string().default(""),
});

export interface DashboardRow {
  kind: "dashboard" | "folder";
  id: string;
  name: string;
  /** The folder, said under the name when the list spans folders. */
  location: string;
  held: string;
  updatedAt: string;
  updatedBy: string;
  sharing: string;
  icon: string;
  href: string;
  /** Where a move starts from. */
  path: string;
  type: "dashboard";
  /** Shown in place of a value this row has none of. */
  blank: "";
}

export function dashboardPage(
  apps: readonly ShaperApp[],
  {
    folder,
    sharing,
    search,
    limit,
    offset,
  }: z.output<typeof dashboardListInput>,
): Page<DashboardRow> {
  const all = ofType(apps, "dashboard");
  const wanted = search.trim().toLowerCase();
  // Searching or filtering looks in every folder at once.
  const everywhere = Boolean(wanted || sharing);
  const rows: DashboardRow[] = all
    .filter(
      (app) =>
        (everywhere || app.path === folder) &&
        (!sharing || (app.visibility ?? "private") === sharing) &&
        `${app.path}${app.name}`.toLowerCase().includes(wanted),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((app) => ({
      kind: "dashboard",
      id: app.id,
      name: app.name,
      location: everywhere ? app.path : "",
      held: "",
      updatedAt: app.updatedAt,
      updatedBy: changedBy(app),
      sharing: VISIBILITY_LABEL[app.visibility ?? "private"],
      icon: "grid",
      href: dashboardPath(app.id),
      path: app.path,
      type: "dashboard",
      blank: "",
    }));
  const folders: DashboardRow[] = everywhere
    ? []
    : folderPaths(apps)
        .filter((path) => parentOf(path) === folder)
        .map((path) => ({
          kind: "folder",
          id: path,
          name: path.slice(folder.length, -1),
          location: "",
          held: held(apps, path),
          updatedAt: "",
          updatedBy: "",
          sharing: "",
          icon: "folder",
          href: folderLink(path),
          path,
          type: "dashboard",
          blank: "",
        }));
  const items = [...folders, ...rows];
  const parts = folder.split("/").filter(Boolean);
  const count = (visibility: string) =>
    all.filter((app) => (app.visibility ?? "private") === visibility).length;
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    counts: {
      sharing: {
        "": all.length,
        public: count("public"),
        "password-protected": count("password-protected"),
        private: count("private"),
      },
    },
    trail: everywhere
      ? [{ label: "In all folders" }]
      : [
          { label: "All folders", link: "/dashboards" },
          ...parts.map((label, index) => ({
            label,
            link: folderLink(`/${parts.slice(0, index + 1).join("/")}/`),
          })),
        ],
  };
}

export const dashboardList = defineResource({
  id: "dashboard-list",
  input: dashboardListInput,
  query: async (input, ctx: ShaperContext) =>
    dashboardPage(await ctx.client.listApps(), input),
  refresh: poll("15s"),
});

export type TaskState = "failed" | "succeeded" | "scheduled" | "never";

export function taskState(app: ShaperApp): TaskState {
  const info = app.taskInfo;
  if (info?.lastRunAt) return info.lastRunSuccess ? "succeeded" : "failed";
  return info?.nextRunAt ? "scheduled" : "never";
}

export const TASK_STATE = {
  failed: { label: "Failed", tone: "unavailable" },
  succeeded: { label: "Succeeded", tone: "healthy" },
  scheduled: { label: "Not run yet", tone: "info" },
  never: { label: "Never run", tone: "muted" },
} as const;

const inState: Record<string, (app: ShaperApp) => boolean> = {
  "": () => true,
  failed: (app) => taskState(app) === "failed",
  scheduled: (app) => Boolean(app.taskInfo?.nextRunAt),
  never: (app) => taskState(app) === "never",
};

/** Failures first, then the ones that run soonest. */
const urgency = (app: ShaperApp) =>
  taskState(app) === "failed" ? "" : (app.taskInfo?.nextRunAt ?? "￿");

export const taskListInput = pageInput.extend({
  state: z.string().default(""),
  folder: z.string().default(""),
});

export function taskPage(
  apps: readonly ShaperApp[],
  { state, folder, search, limit, offset }: z.output<typeof taskListInput>,
) {
  const all = ofType(apps, "task");
  const wanted = search.trim().toLowerCase();
  const rows = all
    .filter(
      (app) =>
        (inState[state] ?? inState[""])?.(app) &&
        (!folder || app.path.startsWith(folder)) &&
        app.name.toLowerCase().includes(wanted),
    )
    .sort(
      (a, b) =>
        urgency(a).localeCompare(urgency(b)) || a.name.localeCompare(b.name),
    );
  return {
    items: rows.slice(offset, offset + limit).map((app) => ({
      id: app.id,
      type: "task" as const,
      name: app.name,
      folder: app.path,
      statusLabel: TASK_STATE[taskState(app)].label,
      statusTone: TASK_STATE[taskState(app)].tone,
      lastRunAt: app.taskInfo?.lastRunAt ?? "",
      lastRunEmpty: "never",
      took: formatDuration(app.taskInfo?.lastRunDuration),
      nextRunAt: app.taskInfo?.nextRunAt ?? "",
      nextRunEmpty: "not scheduled",
    })),
    total: rows.length,
    counts: {
      state: Object.fromEntries(
        Object.entries(inState).map(([value, test]) => [
          value,
          all.filter(test).length,
        ]),
      ),
    },
    choices: {
      folder: [...new Set(all.map((app) => app.path))].sort((a, b) =>
        a.localeCompare(b),
      ),
    },
  } satisfies Page<unknown>;
}

export const taskList = defineResource({
  id: "task-list",
  input: taskListInput,
  query: async (input, ctx: ShaperContext) =>
    taskPage(await ctx.client.listApps(), input),
  refresh: poll("15s"),
});

export const homeHeader = defineResource({
  id: "home-header",
  query: async (_input: undefined, ctx: ShaperContext) => {
    const apps = await ctx.client.listApps();
    const facts: HeaderFact[] = [
      {
        kind: "text",
        label: plural(ofType(apps, "dashboard").length, "dashboard"),
      },
      { kind: "text", label: plural(ofType(apps, "task").length, "task") },
    ];
    return [{ facts }];
  },
  refresh: poll("30s"),
});

/** Failures are tall, so only a few fit before the rest of the page. */
const FAILURES_SHOWN = 3;

export function failuresOf(apps: readonly ShaperApp[]): FailureCardsData {
  const tasks = ofType(apps, "task");
  const failed = tasks
    .filter((app) => taskState(app) === "failed")
    .sort((a, b) =>
      (b.taskInfo?.lastRunAt ?? "").localeCompare(a.taskInfo?.lastRunAt ?? ""),
    );
  const never = tasks.filter((app) => taskState(app) === "never").length;
  return {
    title: "Failing now",
    total: failed.length,
    items: failed.slice(0, FAILURES_SHOWN).map((app) => {
      const lines = (app.content ?? "").split("\n");
      return {
        id: app.id,
        title: app.name,
        streak: 0,
        // Shaper keeps no error for a scheduled run, so the SQL stands in.
        // Its schedule line says when the task runs, not what it does.
        cause:
          lines.find(
            (line) =>
              line.trim() &&
              !line.startsWith("--") &&
              !/::\s*schedule\b/i.test(line),
          ) ?? "",
        detail: [
          app.path,
          app.taskInfo?.lastRunDuration === undefined
            ? ""
            : `took ${formatDuration(app.taskInfo.lastRunDuration)}`,
        ]
          .filter(Boolean)
          .join(" · "),
        at: app.taskInfo?.lastRunAt,
        path: taskPath(app.id),
        log: lines,
        history: [],
        record: { id: app.id },
      };
    }),
    all: {
      label: `Show all ${failed.length} failures`,
      path: "/tasks?state=failed",
    },
    calm: {
      title: "Nothing is failing",
      text: never
        ? `The latest run of every task that ran succeeded. ${plural(never, "task")} never ran.`
        : "The latest run of every task succeeded.",
      action: { label: "See all tasks", path: "/tasks" },
    },
  };
}

export const homeFailures = defineResource({
  id: "home-failures",
  query: async (_input: undefined, ctx: ShaperContext) =>
    failuresOf(await ctx.client.listApps()),
  refresh: poll("15s"),
});

export const failingTaskCount = defineResource({
  id: "failing-task-count",
  query: async (_input: undefined, ctx: ShaperContext) =>
    ofType(await ctx.client.listApps(), "task").filter(
      (app) => taskState(app) === "failed",
    ).length,
  refresh: poll("30s"),
});

const SHOWN = 6;

export const homeNext = defineResource({
  id: "home-next",
  query: async (
    _input: undefined,
    ctx: ShaperContext,
  ): Promise<SummaryData> => ({
    empty: "No task is scheduled.",
    items: ofType(await ctx.client.listApps(), "task")
      .filter((app) => app.taskInfo?.nextRunAt)
      .sort((a, b) =>
        (a.taskInfo?.nextRunAt ?? "").localeCompare(
          b.taskInfo?.nextRunAt ?? "",
        ),
      )
      .slice(0, SHOWN)
      .map((app) => ({
        key: app.id,
        title: app.name,
        detail: app.path,
        at: app.taskInfo?.nextRunAt,
        path: taskPath(app.id),
      })),
  }),
  refresh: poll("15s"),
});

export const homeChanged = defineResource({
  id: "home-changed",
  query: async (
    _input: undefined,
    ctx: ShaperContext,
  ): Promise<SummaryData> => ({
    empty: "There are no dashboards yet.",
    items: ofType(await ctx.client.listApps(), "dashboard")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, SHOWN)
      .map((app) => ({
        key: app.id,
        title: app.name,
        detail: [
          app.path,
          changedBy(app),
          (app.visibility ?? "private") === "private"
            ? ""
            : VISIBILITY_LABEL[app.visibility ?? "private"],
        ]
          .filter(Boolean)
          .join(" · "),
        at: app.updatedAt,
        path: dashboardPath(app.id),
      })),
  }),
  refresh: poll("15s"),
});
