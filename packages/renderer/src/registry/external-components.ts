import type { PageNode } from "@northgraindata/dsui-adapter-sdk";
import { extensionKit } from "@northgraindata/dsui-adapter-sdk/components/ui/extension-kit";
import { type NodesProps, type UiKit, uiKit } from "@northgraindata/dsui-ui";
import type { ComponentType } from "react";
import * as React from "react";
import * as ReactDOM from "react-dom";
// biome-ignore lint/suspicious/noImportCycles: the node renderer resolves components through this registry, and only reads this import when a plugin draws nodes, so the cycle is safe
import { PageNodeRenderer } from "../page/page-node-renderer";
import type { RendererClient } from "../types/renderer-types";
import type { ComponentProps } from "./component-registry";

type ComponentBundle = {
  default?: Record<string, ComponentType<ComponentProps>>;
  components?: Record<string, ComponentType<ComponentProps>>;
  createComponents?: (
    react: typeof React,
    reactDOM: typeof ReactDOM,
    ui: UiKit,
  ) => Record<string, ComponentType<ComponentProps>>;
};

/**
 * Draws a node tree a plugin resource returned, with the host's renderer, so a
 * plugin can embed its own view anywhere a component is drawn.
 */
function Nodes({ client, nodes }: NodesProps) {
  return React.createElement(
    React.Fragment,
    null,
    (nodes as readonly PageNode[]).map((node, index) =>
      React.createElement(PageNodeRenderer, {
        key: index,
        client: client as RendererClient,
        node,
      }),
    ),
  );
}

/** Every part is required, so a missing one fails the type check here. */
const hostKit: UiKit = { ...uiKit, ...extensionKit, Nodes };

const bundles = new Map<string, Promise<ComponentBundle>>();

export function loadExternalComponent(
  componentId: string,
  browserUrl?: string,
): Promise<ComponentType<ComponentProps> | null> {
  // `browserUrl` is filled in by the host, which knows whether the component
  // came from an adapter or a plugin. Guessing the URL from the id prefix sent
  // a plugin's own component to `/api/v1/adapters/...`, where no such adapter
  // exists, so the lookup failed on a 404 for a bundle that was served all
  // along. Only adapters fall back to a derived path.
  const adapterId = componentId.split("/", 1)[0];
  if (!browserUrl && !adapterId) return Promise.resolve(null);
  const url =
    browserUrl ??
    `/api/v1/adapters/${encodeURIComponent(adapterId)}/components.mjs`;
  let bundle = bundles.get(url);
  if (!bundle) {
    bundle = import(/* @vite-ignore */ url) as Promise<ComponentBundle>;
    bundles.set(url, bundle);
  }
  return bundle
    .then((module) => {
      const components = module.createComponents
        ? module.createComponents(React, ReactDOM, hostKit)
        : (module.default ?? module.components);
      if (components) return components[componentId] ?? null;
      const legacy = Object.getOwnPropertyDescriptor(
        module,
        componentId,
      )?.value;
      return typeof legacy === "function"
        ? (legacy as ComponentType<ComponentProps>)
        : null;
    })
    .catch(() => null);
}
