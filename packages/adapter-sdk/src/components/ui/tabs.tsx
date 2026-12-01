import type { PageNode, TabsItem } from "@northgraindata/dsui-adapter-sdk";
import { Fragment } from "react";
import type { ComponentProps as RegistryViewProps } from "../runtime";
import { positioned } from "./keys";
import { TabList } from "./tab-list";
import { usePropState } from "./use-prop-state";

export default function Tabs({
  client,
  node,
  renderNode,
  context,
}: RegistryViewProps) {
  // Linked tabs are chosen by the route, which arrives as a new default.
  const [selected, setSelected] = usePropState<number>(
    node.kind === "tabs" ? (node.props.defaultIndex ?? 0) : 0,
  );
  if (node.kind !== "tabs") return null;
  const item = node.props.items[selected];
  const content: readonly PageNode[] = item
    ? "kind" in item.content
      ? [item.content]
      : item.content
    : [];
  return (
    <div className="dsui-workspace-tabs">
      <TabList
        items={node.props.items}
        selected={selected}
        onSelect={(index) => {
          const tab: TabsItem | undefined = node.props.items[index];
          if (tab?.link) client.navigate(tab.link);
          else setSelected(index);
        }}
      />
      {/* Keyed by tab so panels never inherit each other's state. */}
      <div
        className="mt-component grid grid-cols-[minmax(0,1fr)] gap-component"
        key={selected}
      >
        {positioned(content).map(({ item: child, key }) => (
          <Fragment key={key}>{renderNode(client, child, context)}</Fragment>
        ))}
      </div>
    </div>
  );
}
