import type { UiKit } from "@northgraindata/dsui-ui/kit";
import type * as ReactTypes from "react";
import type * as ReactDOMTypes from "react-dom";
import { AgentDrawer, AgentLauncher } from "./chat/chat";
import { initializeUi } from "./chat/host-ui";
import { initializeReact } from "./chat/react";
export function createComponents(
  react: typeof ReactTypes,
  reactDOM: typeof ReactDOMTypes,
  ui: UiKit,
) {
  initializeReact(react, reactDOM);
  initializeUi(ui);
  return {
    "ai-agent/launcher": AgentLauncher,
    "ai-agent/drawer": AgentDrawer,
  };
}
