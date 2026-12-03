import type { UiKit } from "@northgraindata/dsui-ui/kit";
import type * as ReactTypes from "react";
import { initializeUi } from "./host-ui";
import { Overview } from "./overview";
import { initializeReact } from "./react";
import { Service } from "./service";

export function createComponents(
  react: typeof ReactTypes,
  _reactDom: unknown,
  ui: UiKit,
) {
  initializeReact(react);
  initializeUi(ui);
  return {
    "health/overview": Overview,
    "health/service": Service,
  };
}
