import type { UiKit } from "@northgraindata/dsui-ui/kit";
import type * as ReactTypes from "react";
import { initializeUi } from "./ui/host-ui";
import { initializeReact } from "./ui/react";
import { DoctorScreen } from "./ui/screen";

export function createComponents(
  react: typeof ReactTypes,
  _reactDom: unknown,
  ui: UiKit,
) {
  initializeReact(react);
  initializeUi(ui);
  return { "dbt-doctor/screen": DoctorScreen };
}
