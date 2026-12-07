import { defineComponent, definePage } from "@northgraindata/dsui-plugin-sdk";
import { type DexContext, findProject } from "./resources.js";

const Screen = defineComponent<{
  projectId?: string;
  identifier?: string;
  metric?: string;
}>({
  id: "dex/screen",
  path: "./browser.tsx",
});

export const projectsPage = definePage<"/dex", DexContext>({
  path: "/dex",
  render: () => Screen({}),
});

export const projectPage = definePage<"/projects/:projectId", DexContext>({
  path: "/projects/:projectId",
  render: ({ context, params }) =>
    Screen({
      projectId: findProject(context.config, context.storage, params.projectId)
        .id,
    }),
});

export const tablePage = definePage<
  "/projects/:projectId/tables/:identifier",
  DexContext
>({
  path: "/projects/:projectId/tables/:identifier",
  render: ({ context, params }) =>
    Screen({
      projectId: findProject(context.config, context.storage, params.projectId)
        .id,
      identifier: params.identifier,
    }),
});

export const metricPage = definePage<
  "/projects/:projectId/metrics/:metric",
  DexContext
>({
  path: "/projects/:projectId/metrics/:metric",
  render: ({ context, params }) =>
    Screen({
      projectId: findProject(context.config, context.storage, params.projectId)
        .id,
      metric: params.metric,
    }),
});
