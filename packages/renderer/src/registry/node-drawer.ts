import type { PageNode } from "@northgraindata/dsui-adapter-sdk";
import type { ReactNode } from "react";
import type { RendererClient } from "../types/renderer-types";

type Drawer = (client: RendererClient, node: PageNode) => ReactNode;

let drawer: Drawer | undefined;

/**
 * Lets a plugin's embedded nodes be drawn without importing the page renderer,
 * which imports the components that need this. The page renderer registers
 * itself when it loads, so this module imports nothing from the renderer.
 */
export function registerNodeDrawer(next: Drawer): void {
  drawer = next;
}

export function drawNode(client: RendererClient, node: PageNode): ReactNode {
  return drawer ? drawer(client, node) : null;
}
