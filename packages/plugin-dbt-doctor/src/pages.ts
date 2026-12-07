import { defineComponent, definePage } from "@northgraindata/dsui-plugin-sdk";
import { type DoctorContext, findProject } from "./resources.js";

const Screen = defineComponent<{ projectId?: string }>({
  id: "dbt-doctor/screen",
  path: "./browser.tsx",
});

export const projectsPage = definePage<"/dbt-doctor", DoctorContext>({
  path: "/dbt-doctor",
  render: () => Screen({}),
});

export const projectPage = definePage<"/projects/:projectId", DoctorContext>({
  path: "/projects/:projectId",
  render: ({ context, params }) =>
    Screen({
      projectId: findProject(context.config, context.storage, params.projectId)
        .id,
    }),
});
