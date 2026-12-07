import type { UiKit } from "@northgraindata/dsui-ui/kit";
import type * as ReactTypes from "react";
import { initializeUi } from "./host-ui";
import { initializeReact } from "./react";
import { StatusPageView } from "./ui/page";
import { StatusPagesPage } from "./ui/status-pages";

export function createComponents(
  react: typeof ReactTypes,
  _reactDom: unknown,
  ui: UiKit,
) {
  initializeReact(react);
  initializeUi(ui);
  return {
    "status-pages/overview": StatusPagesPage,
    "status-pages/page": StatusPageView,
  };
}
