/* The row of tabs, for pages and for an adapter's own components. */
export interface TabListItem {
  label: string;
  count?: number;
  tone?: string;
  align?: "start" | "end";
}

function TabGroup({
  entries,
  selected,
  onSelect,
}: {
  entries: readonly { tab: TabListItem; index: number }[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div role="tablist" className="dsui-segments" data-dsui-scroll>
      {entries.map(({ tab, index }) => (
        <button
          key={tab.label}
          type="button"
          role="tab"
          aria-selected={selected === index}
          onClick={() => onSelect(index)}
        >
          {tab.tone && (tab.count === undefined || tab.count > 0) ? (
            <i aria-hidden="true" data-tone={tab.tone} />
          ) : null}
          {tab.label}
          {tab.count === undefined ? null : (
            <b>{tab.count.toLocaleString("en-US")}</b>
          )}
        </button>
      ))}
    </div>
  );
}

export function TabList({
  items,
  selected,
  onSelect,
}: {
  items: readonly TabListItem[];
  /** The chosen tab's position. */
  selected: number;
  onSelect: (index: number) => void;
}) {
  const indexed = items.map((tab, index) => ({ tab, index }));
  const start = indexed.filter((entry) => entry.tab.align !== "end");
  const end = indexed.filter((entry) => entry.tab.align === "end");
  if (end.length === 0) {
    return (
      <TabGroup entries={indexed} selected={selected} onSelect={onSelect} />
    );
  }
  return (
    <div className="dsui-tabs-row">
      <TabGroup entries={start} selected={selected} onSelect={onSelect} />
      <TabGroup entries={end} selected={selected} onSelect={onSelect} />
    </div>
  );
}
