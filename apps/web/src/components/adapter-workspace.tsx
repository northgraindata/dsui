import type { AdapterNavigation } from "@northgraindata/dsui-adapter-sdk";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Service } from "../api";
import { usePageCounts } from "../features/adapter-workspace/use-page-counts";
import {
  PluginSlot,
  usePluginSlotBatch,
} from "../features/plugins/plugin-slots";
import { navigablePagePaths, pageLabel } from "../service-pages";
import { AdapterTabs } from "./adapter-tabs";
import { Icon } from "./icon";
import { ServiceMark } from "./service-mark";
import { useTopbarTabsSlot } from "./topbar-slot";

function pageIcon(path: string) {
  return (
    {
      "/": "home",
      "/query": "play",
      "/data": "folder",
      "/tables": "table",
      "/schemas": "schema",
      "/extensions": "layers",
      "/files": "file",
      "/activity": "activity",
      "/warehouses": "cpu",
      "/usage": "layers",
    }[path] ?? "grid"
  );
}

function PageMark({ art, path }: { art?: string; path: string }) {
  return art ? (
    <img className="adapter-page-art" src={art} width={28} height={28} alt="" />
  ) : (
    <Icon name={pageIcon(path)} />
  );
}

export function AdapterWorkspace({
  service,
  services,
  paths,
  navigation,
  path,
  children,
  embedded = false,
  secondary,
  onSelectPage,
}: {
  service: Service;
  services: Service[];
  paths: string[];
  /** The adapter's own sidebar; without it the pages are listed as they are. */
  navigation?: AdapterNavigation;
  path?: string;
  children: ReactNode;
  embedded?: boolean;
  secondary?: ReactNode;
  onSelectPage?: (path: string) => void;
}) {
  const pages = navigablePagePaths(paths);
  const declared = new Map(
    navigation
      ?.flatMap((group) => group.items)
      .map((item) => [item.path, item]),
  );
  const labelOf = (item: string) =>
    declared.get(item)?.label ?? pageLabel(item);
  const counts = usePageCounts(service.id, navigation);
  const tabsSlot = useTopbarTabsSlot();
  const pluginSlots = usePluginSlotBatch(
    "service.workspace.after-header",
    service.id,
  );
  const active = (item: string) =>
    item === path || (item !== "/" && path?.startsWith(`${item}/`));
  const pageLink = (item: string, icons: boolean) => (
    <Link
      key={item}
      data-dsui-overlay-target={`service.workspace.page.${item === "/" ? "overview" : item.slice(1)}`}
      activeOptions={{ exact: true }}
      to="/services/$serviceId/$"
      params={{ serviceId: service.id, _splat: item.slice(1) }}
      aria-current={active(item) ? "page" : undefined}
      aria-label={
        counts[item]
          ? `${labelOf(item)}, ${counts[item]} need attention`
          : labelOf(item)
      }
      title={labelOf(item)}
    >
      {icons && <PageMark art={declared.get(item)?.art} path={item} />}
      <span>{labelOf(item)}</span>
      {counts[item] ? (
        <b
          className="adapter-page-count"
          data-alert={declared.get(item)?.count?.alert ? "" : undefined}
        >
          {counts[item].toLocaleString("en-US")}
        </b>
      ) : null}
    </Link>
  );

  // The headline introduces the adapter, so it belongs on its overview;
  // split panes keep the header elsewhere for their page switcher.
  // An adapter that declares its navigation heads every page itself.
  const showIdentity = (!path || path === "/") && !navigation;
  const showActions = embedded || Boolean(secondary);
  const content = (
    <div className="adapter-main-content">
      {(showIdentity || showActions) && (
        <header
          className="adapter-heading flex items-center justify-between"
          data-dsui-overlay-target="service.workspace.header"
        >
          {showIdentity ? (
            <div className="adapter-heading-identity">
              <ServiceMark
                adapter={service.adapter}
                logo={service.logo}
                size={embedded ? 44 : 64}
              />
              <div>
                <h1>{service.name}</h1>
                {!embedded && (
                  <p>
                    {service.adapter === "snowflake"
                      ? "Explore databases, warehouses, and queries."
                      : "Explore your data, browse schemas, tables and files."}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <span />
          )}
          {showActions && (
            <div className="adapter-pane-actions">
              <select
                aria-label={`${service.name} page`}
                value={pages.find(active) ?? pages[0] ?? ""}
                onChange={(event) => onSelectPage?.(event.target.value)}
              >
                {pages.map((item) => (
                  <option key={item} value={item}>
                    {labelOf(item)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>
      )}
      <PluginSlot
        serviceId={service.id}
        results={pluginSlots.results}
        error={pluginSlots.error}
      />
      <div data-dsui-overlay-target="service.workspace.content">{children}</div>
    </div>
  );

  return (
    <div
      className="adapter-layout"
      data-split={Boolean(secondary)}
      data-embedded={embedded}
    >
      {!embedded && (
        <aside className="adapter-sidebar">
          <Link to="/" className="adapter-back">
            <Icon name="chevron" size={14} />
            Back to home
          </Link>
          <div className="adapter-identity">
            <ServiceMark
              adapter={service.adapter}
              logo={service.logo}
              size={48}
            />
            <div>
              <strong>{service.name}</strong>
              <small>
                <span className="health-dot" data-health={service.health} />
                {service.health === "healthy" ? "Connected" : service.health}
              </small>
            </div>
          </div>
          <nav
            className="adapter-pages"
            aria-label="Adapter pages"
            data-grouped={navigation ? "" : undefined}
            data-dsui-overlay-target="service.workspace.navigation"
          >
            {navigation
              ? navigation.map((group) => (
                  <div key={group.group ?? group.items[0]?.path}>
                    {group.group ? <p>{group.group}</p> : null}
                    {group.items.map((item) => pageLink(item.path, true))}
                  </div>
                ))
              : pages.map((item) => pageLink(item, true))}
          </nav>
        </aside>
      )}
      <div className="adapter-main">
        {!embedded &&
          tabsSlot &&
          createPortal(
            <AdapterTabs services={services} activeServiceId={service.id} />,
            tabsSlot,
          )}
        {secondary ? (
          <div className="adapter-pane-grid">
            {content}
            <div className="adapter-secondary-pane">{secondary}</div>
          </div>
        ) : (
          content
        )}
      </div>
    </div>
  );
}
