import { definePage } from "@northgraindata/dsui-adapter-sdk";
import { DbtOverview } from "../components.js";

export const overviewPage = definePage({
  path: "/",
  render: () => [DbtOverview({})],
});
