import type { AdapterNavigation } from "@northgraindata/dsui-adapter-sdk";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { executeResource, type Service } from "../api";
import {
  usePageCounts,
  useShownPages,
} from "../features/adapter-workspace/use-page-counts";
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
  const sidebar = useShownPages(service.id, navigation);
  const tabsSlot = useTopbarTabsSlot();
  const pluginSlots = usePluginSlotBatch(
    "service.workspace.after-header",
    service.id,
  );
  const active = (item: string) =>
    item === path ||
    (item !== "/" && !item.includes(":") && path?.startsWith(`${item}/`)) ||
    (item.startsWith("/buckets/") &&
      !item.endsWith("/settings") &&
      path?.startsWith("/buckets/") &&
      !path.endsWith("/settings"));
  const pageLink = (item: string, icons: boolean, pattern?: string) => {
    const key = pattern ?? item;
    return (
      <Link
        key={item}
        data-dsui-overlay-target={`service.workspace.page.${key === "/" ? "overview" : key.slice(1)}`}
        activeOptions={{ exact: true }}
        to="/services/$serviceId/$"
        params={{ serviceId: service.id, _splat: item.slice(1) }}
        aria-current={active(item) ? "page" : undefined}
        aria-label={
          counts[key]
            ? `${labelOf(key)}, ${counts[key]} need attention`
            : labelOf(key)
        }
        title={labelOf(key)}
      >
        {icons && <PageMark art={declared.get(key)?.art} path={key} />}
        <span>{labelOf(key)}</span>
        {counts[key] ? (
          <b
            className="adapter-page-count"
            data-alert={declared.get(key)?.count?.alert ? "" : undefined}
          >
            {counts[key].toLocaleString("en-US")}
          </b>
        ) : null}
      </Link>
    );
  };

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
            {sidebar
              ? sidebar.map((group) =>
                  group.switcher ? (
                    <SidebarSwitcherGroup
                      key={group.group ?? group.switcher.pathPrefix}
                      serviceId={service.id}
                      group={group}
                      currentPath={path ?? "/"}
                      renderLink={pageLink}
                    />
                  ) : (
                    <div key={group.group ?? group.items[0]?.path}>
                      {group.group ? <p>{group.group}</p> : null}
                      {group.items.map((item) => pageLink(item.path, true))}
                    </div>
                  ),
                )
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

function SidebarSwitcherGroup({
  serviceId,
  group,
  currentPath,
  renderLink,
}: {
  serviceId: string;
  group: AdapterNavigation[number];
  currentPath: string;
  renderLink: RenderLinkFn;
}) {
  const navigate = useNavigate();
  const switcher = group.switcher;
  const [remembered, setRemembered] = useState("");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const [choices, setChoices] = useState<{ name: string; region?: string }[]>(
    [],
  );
  const fromPath =
    switcher && currentPath.startsWith(switcher.pathPrefix)
      ? decodeURIComponent(
          currentPath.slice(switcher.pathPrefix.length).split("/")[0] ?? "",
        )
      : "";
  useEffect(() => {
    if (fromPath) setRemembered(fromPath);
  }, [fromPath]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [open]);
  const activeName = fromPath || remembered;
  useEffect(() => {
    if (!switcher || !activeName) return;
    let active = true;
    void executeResource(serviceId, switcher.resource, {})
      .then((res) => {
        if (!active || !Array.isArray(res.data)) return;
        setChoices(
          res.data.map((item) => ({
            name: String((item as { name?: string }).name ?? ""),
            region: (item as { region?: string }).region,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [serviceId, switcher, activeName]);
  if (!switcher || !activeName) return null;
  const allChoices = choices.some((c) => c.name === activeName)
    ? choices
    : [{ name: activeName }, ...choices];
  const currentChoice = allChoices.find((c) => c.name === activeName);
  const matching = allChoices
    .filter((c) => c.name.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const resolve = (pattern: string, name: string) =>
    pattern.replace(/:[^/]+/, encodeURIComponent(name));
  const suffix =
    fromPath && currentPath.endsWith("/settings") ? "/settings" : "";
  return (
    <div>
      {group.group ? <p>{group.group}</p> : null}
      <div className="adapter-sidebar-switch" ref={rootRef}>
        <button
          type="button"
          className="adapter-sidebar-switch-trigger"
          aria-expanded={open}
          aria-label={group.group ?? "Switch open item"}
          onClick={() => {
            setFilter("");
            setOpen((v) => !v);
          }}
        >
          <span>
            <strong>{activeName}</strong>
            {currentChoice?.region ? (
              <small>{currentChoice.region}</small>
            ) : null}
          </span>
          <Icon name="down" size={14} />
        </button>
        {open ? (
          <div className="adapter-sidebar-switch-menu">
            <input
              aria-label="Find a bucket to open"
              placeholder={`Find in ${allChoices.length} buckets`}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <ul>
              {matching.map((choice) => (
                <li key={choice.name}>
                  <button
                    type="button"
                    aria-current={
                      choice.name === activeName ? "true" : undefined
                    }
                    onClick={() => {
                      setOpen(false);
                      void navigate({
                        to: "/services/$serviceId/$",
                        params: {
                          serviceId,
                          _splat: `${switcher.pathPrefix.slice(1)}${encodeURIComponent(choice.name)}${suffix}`,
                        },
                      });
                    }}
                  >
                    <span>{choice.name}</span>
                    {choice.region ? <small>{choice.region}</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {group.items.map((item) =>
        renderLink(resolve(item.path, activeName), true, item.path),
      )}
    </div>
  );
}

type RenderLinkFn = (
  item: string,
  icons: boolean,
  pattern?: string,
) => ReactNode;
