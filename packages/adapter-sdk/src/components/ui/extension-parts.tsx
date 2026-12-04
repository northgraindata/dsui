/*
 * Page parts for extension screens, which render from their own data instead
 * of page nodes. They use the markup and styles of the node components.
 */
import type {
  PageHeadingProps,
  RecordRowsProps,
  SearchFieldProps,
  ToolbarProps,
} from "@northgraindata/dsui-ui/kit";
import type { CSSProperties } from "react";
import { WorkbenchIcon } from "./icons";

export function PageHeading({
  art,
  title,
  subtitle,
  crumbs,
  actions,
}: PageHeadingProps) {
  return (
    <header className="dsui-page-header" data-art={art ? "" : undefined}>
      {crumbs?.length ? (
        <nav className="dsui-page-header-crumbs" aria-label="Breadcrumbs">
          {crumbs.map((crumb) => (
            <button type="button" key={crumb.label} onClick={crumb.onOpen}>
              {crumb.label} /
            </button>
          ))}
        </nav>
      ) : null}
      <div className="dsui-page-header-main">
        {art ? (
          <img
            className="dsui-page-header-art"
            src={art}
            width={52}
            height={52}
            alt=""
          />
        ) : null}
        <div className="dsui-page-header-copy">
          <h1 className="m-0 text-[17px] font-semibold text-primary">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1 text-[12px] text-secondary">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="dsui-page-header-actions">{actions}</div>
      ) : null}
    </header>
  );
}

export function Toolbar({ children }: ToolbarProps) {
  return (
    <div className="dsui-paged" data-variant="records">
      <div className="dsui-paged-toolbar">{children}</div>
    </div>
  );
}

export function SearchField({ label, value, onChange }: SearchFieldProps) {
  return (
    <label className="dsui-list-search">
      <WorkbenchIcon name="search" size={14} />
      <input
        type="search"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function RecordRows<T>({
  items,
  columns,
  keyOf,
  onOpen,
  labelOf,
  minWidth = 0,
}: RecordRowsProps<T>) {
  const style: CSSProperties & Record<"--dsui-record-columns", string> = {
    minWidth,
    "--dsui-record-columns": columns.map((column) => column.width).join(" "),
  };
  const cells = (item: T) =>
    columns.map((column) => (
      <span className="dsui-record-cell" key={column.id}>
        {column.cell(item)}
      </span>
    ));
  return (
    <div className="dsui-records-scroll" data-dsui-scroll>
      <div className="dsui-records-body" style={style}>
        <div className="dsui-records-head">
          {columns.map((column) => (
            <span key={column.id}>{column.header}</span>
          ))}
        </div>
        {items.map((item) =>
          onOpen ? (
            // biome-ignore lint/a11y/useSemanticElements: a row may hold its own controls
            <div
              className="dsui-record"
              key={keyOf(item)}
              role="link"
              tabIndex={0}
              aria-label={labelOf?.(item)}
              onClick={(event) => {
                const own = (event.target as Element).closest("button, a");
                if (!own) onOpen(item);
              }}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  event.target === event.currentTarget
                )
                  onOpen(item);
              }}
            >
              {cells(item)}
            </div>
          ) : (
            <div className="dsui-record" key={keyOf(item)}>
              {cells(item)}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
