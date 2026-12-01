import {
  type DataSource,
  defineComponent,
  z,
} from "@northgraindata/dsui-adapter-sdk";

export const RunTimeline = defineComponent<{ source: DataSource }>({
  id: "dagster/run-timeline",
  path: "./components/run-timeline.tsx",
  props: z.object({ source: z.unknown() }),
});
