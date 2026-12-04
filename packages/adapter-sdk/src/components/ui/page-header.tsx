import type { ComponentProps as RegistryViewProps } from "../runtime";
import { HeaderFacts } from "./header-facts";
import { WorkbenchIcon } from "./icons";
import { positioned } from "./keys";

/** Page header: title with optional description. */
export default function PageHeader({
  client,
  node,
  renderNode,
  context,
}: RegistryViewProps) {
  if (node.kind !== "page-header") return null;
  const title = resolve(node.props.title, context);
  const description = resolve(node.props.description, context);
  const icon = resolve(node.props.icon, context);
  const meta = resolve(node.props.meta, context);
  const badge = node.props.badge
    ? {
        label: resolve(node.props.badge.label, context),
        tone: resolve(node.props.badge.tone, context),
      }
    : undefined;
  const crumbs = node.props.crumbs ?? [];
  const facts = node.props.facts
    ? context?.[node.props.facts.field]
    : undefined;
  return (
    <header
      className="dsui-page-header"
      data-variant={node.props.variant ?? "default"}
      data-art={node.props.art ? "" : undefined}
    >
      {crumbs.length ? (
        <nav className="dsui-page-header-crumbs" aria-label="Breadcrumbs">
          {crumbs.map((crumb: { label: string; link: string }) => (
            <button
              type="button"
              key={crumb.link}
              onClick={() => client.navigate(crumb.link)}
            >
              {crumb.label} /
            </button>
          ))}
        </nav>
      ) : null}
      <div className="dsui-page-header-main">
        {node.props.art ? (
          <img
            className="dsui-page-header-art"
            src={node.props.art}
            width={52}
            height={52}
            alt=""
          />
        ) : null}
        {icon ? <WorkbenchIcon name={icon} size={28} /> : null}
        <div className="dsui-page-header-copy">
          <h1 className="m-0 text-[17px] font-semibold text-primary">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-[12px] text-secondary">{description}</p>
          ) : null}
          <HeaderFacts value={facts} onOpen={(path) => client.navigate(path)} />
          {node.props.tags ? (
            <div className="dsui-page-header-tags">
              {positioned(nodes(node.props.tags)).map(
                ({ item: child, key }) => (
                  <span key={key}>{renderNode(client, child, context)}</span>
                ),
              )}
            </div>
          ) : null}
        </div>
      </div>
      {meta ? <span className="dsui-page-header-meta">{meta}</span> : null}
      {badge?.label ? (
        <span data-tone={badge.tone ?? "info"}>{badge.label}</span>
      ) : null}
      {node.props.actions ? (
        <div className="dsui-page-header-actions">
          {positioned(nodes(node.props.actions)).map(({ item: child, key }) => (
            <span key={key}>{renderNode(client, child, context)}</span>
          ))}
        </div>
      ) : null}
    </header>
  );
}

function nodes(
  value:
    | import("@northgraindata/dsui-adapter-sdk").PageNode
    | readonly import("@northgraindata/dsui-adapter-sdk").PageNode[],
) {
  return "kind" in value ? [value] : value;
}

function resolve(
  value: unknown,
  context: Record<string, unknown> | undefined,
): string | undefined {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || !("field" in value))
    return undefined;
  const resolved = String(value.field)
    .split(".")
    .reduce<unknown>((current, key) => {
      if (current && typeof current === "object")
        return (current as Record<string, unknown>)[key];
      return undefined;
    }, context);
  return resolved === undefined || resolved === null
    ? undefined
    : String(resolved);
}
