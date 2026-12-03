import {
  defineComponent,
  definePage,
  type PluginContext,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import type { HealthConfig } from "../config.js";

type HealthContext = PluginContext<HealthConfig>;

const Overview = defineComponent({
  id: "health/overview",
  path: "./browser.tsx",
});
const Service = defineComponent<{ serviceId: string }>({
  id: "health/service",
  path: "./browser.tsx",
  props: z.object({ serviceId: z.string() }),
});
export const servicePage = definePage<"/services/:id", HealthContext>({
  path: "/services/:id",
  render: ({ params }) => [Service({ serviceId: params.id })],
});

export const overviewPage = definePage<"/health", HealthContext>({
  path: "/health",
  render: () => [Overview()],
});
