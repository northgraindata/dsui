import {
  defineComponent,
  definePage,
  type PluginContext,
} from "@northgraindata/dsui-plugin-sdk";

type MonitoringConfig = {
  paths: { path: string; mount: string }[];
  maxVolumes: number;
};

const Overview = defineComponent({
  id: "monitoring/overview",
  path: "./browser.tsx",
});

export const overviewPage = definePage<
  "/monitoring",
  PluginContext<MonitoringConfig>
>({
  path: "/monitoring",
  render: () => [Overview()],
});
