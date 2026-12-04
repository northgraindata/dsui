/*
 * A database's settings. Where the tool says a setting's default, the list
 * opens on the ones that were changed.
 */
import type { ReactNode } from "react";
import {
  Choice,
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "./list";
import { SettingName } from "./record-parts";
import { type Field, RecordTable } from "./record-table";
import { Panel } from "./ui";

export interface Setting {
  name: string;
  description: string;
  value: string;
  /** The default, where the tool gives one. */
  standard?: string;
  changed?: boolean;
  /** The tool's own grouping, such as a scope or category. */
  kind: string;
  /** Said under the value, such as that a restart is still needed. */
  note?: string;
}

export function SettingsList({
  id,
  settings,
  kindNames,
  actions,
}: {
  id: string;
  settings: readonly Setting[];
  kindNames?: Record<string, string>;
  /** What can be done to one setting. */
  actions?: (setting: Setting) => ReactNode;
}) {
  const comparable = settings.some((item) => item.standard !== undefined);
  const [filters, setFilters] = useRemembered(`${id}:settings`, {
    text: "",
    kind: "",
    show: comparable ? "changed" : "all",
  });
  const matching = settings.filter(
    (item) =>
      (!filters.kind || item.kind === filters.kind) &&
      `${item.name} ${item.description}`
        .toLowerCase()
        .includes(filters.text.toLowerCase()),
  );
  const rows = matching.filter(
    (item) => filters.show === "all" || item.changed,
  );
  const { visible, pager } = usePages(
    `${id}:settings`,
    rows,
    JSON.stringify(filters),
  );
  const fields: Field<Setting>[] = [
    {
      id: "name",
      header: "Setting",
      width: "minmax(240px, 1fr)",
      cell: (item) => (
        <SettingName name={item.name} description={item.description} />
      ),
    },
    {
      id: "value",
      header: "Value",
      width: "minmax(0, 210px)",
      cell: (item) => (
        <span className="rx-two">
          <code
            className={item.changed ? "rx-changed" : "rx-engine"}
            title={item.value}
          >
            {item.value}
          </code>
          {item.note ? <em>{item.note}</em> : null}
        </span>
      ),
    },
    ...(comparable
      ? [
          {
            id: "default",
            header: "Default",
            width: "120px",
            cell: (item: Setting) => (
              <code className="rx-type" title={item.standard}>
                {item.standard}
              </code>
            ),
          },
        ]
      : []),
    {
      id: "kind",
      header: "Kind",
      width: "130px",
      cell: (item) => (
        <span className="rx-engine">{kindNames?.[item.kind] ?? item.kind}</span>
      ),
    },
    ...(actions
      ? [{ id: "actions", width: "72px", cell: actions } as Field<Setting>]
      : []),
  ];
  return (
    <>
      <Toolbar>
        {comparable ? (
          <Segments
            label="Show"
            value={filters.show}
            onChange={(show) => setFilters({ ...filters, show })}
            options={[
              {
                value: "changed",
                label: "Changed",
                count: matching.filter((item) => item.changed).length,
              },
              { value: "all", label: "All", count: matching.length },
            ]}
          />
        ) : null}
        <Search
          label="Search settings"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Every kind"
          value={filters.kind}
          options={unique(settings.map((item) => item.kind))}
          names={kindNames}
          onChange={(kind) => setFilters({ ...filters, kind })}
        />
      </Toolbar>
      <Panel flush>
        <RecordTable
          className="rx-settings"
          items={visible}
          fields={fields}
          keyOf={(item) => item.name}
          minWidth={comparable ? 720 : 620}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ text: "", kind: "", show: "all" })}
          />
        )}
      </Panel>
    </>
  );
}
