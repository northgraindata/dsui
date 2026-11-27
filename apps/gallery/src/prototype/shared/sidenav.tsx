/* An adapter's pages, grouped under short headings, each with its own art. */
import type { ReactNode } from "react";
import { go } from "./ui";

export interface NavItem {
  label: string;
  art: ReactNode;
  path: string;
  /** Also current on pages under these. */
  owns?: readonly string[];
  /** Shown only for something that needs attention. */
  count?: number;
}

export interface NavGroup {
  group?: string;
  items: readonly NavItem[];
}

export function Nav({
  path,
  groups,
}: {
  path: string;
  groups: readonly NavGroup[];
}) {
  // A filtered list is still that list.
  const pathname = path.split("?")[0] ?? "/";
  const within = (item: NavItem) =>
    item.path === "/"
      ? pathname === "/"
      : [item.path, ...(item.owns ?? [])].some(
          (target) => pathname === target || pathname.startsWith(`${target}/`),
        );
  return (
    <nav>
      {groups.map((section) => (
        <div key={section.group ?? section.items[0]?.path}>
          {section.group ? <p>{section.group}</p> : null}
          {section.items.map((item) => (
            <button
              type="button"
              key={item.path}
              className="ax-nav"
              title={item.label}
              aria-current={within(item) ? "page" : undefined}
              onClick={() => go(item.path)}
            >
              {item.art}
              <span>{item.label}</span>
              {item.count ? <b data-alert="true">{item.count}</b> : null}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
