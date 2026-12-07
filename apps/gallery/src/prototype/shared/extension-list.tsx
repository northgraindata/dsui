/* Every extension in one list, with what each is for one click away. */
import { Fragment, type ReactNode, useState } from "react";
import { Glyph, type GlyphName } from "./glyphs";
import {
  Choice,
  Empty,
  Search,
  Toolbar,
  usePages,
  useRemembered,
} from "./list";
import { Pill } from "./records";
import { Panel } from "./ui";
import "./extension-list.css";

export interface ExtensionState {
  label: string;
  tone: string;
  icon: GlyphName;
}

export interface ExtensionRow {
  name: string;
  description: string;
  /** A key of the list's states. */
  state: string;
  facts: [label: string, value: string][];
  /** On the row. */
  action?: ReactNode;
  /** Once open. */
  more?: ReactNode;
}

export function ExtensionList({
  id,
  items,
  states,
}: {
  id: string;
  /** In the order to show, with what is in use on top. */
  items: readonly ExtensionRow[];
  states: Record<string, ExtensionState>;
}) {
  const [filters, setFilters] = useRemembered(`${id}:extensions`, {
    text: "",
    state: "",
  });
  const [open, setOpen] = useState("");
  const rows = items.filter(
    (item) =>
      (!filters.state || item.state === filters.state) &&
      `${item.name} ${item.description}`
        .toLowerCase()
        .includes(filters.text.toLowerCase()),
  );
  const { visible, pager } = usePages(
    `${id}:extensions`,
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Toolbar>
        <Search
          label="Search extensions"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any state"
          value={filters.state}
          options={[]}
          rich={{
            allIcon: <Glyph name="layers" size={14} />,
            options: Object.entries(states).map(([value, state]) => ({
              value,
              label: state.label,
              icon: <Glyph name={state.icon} size={14} />,
            })),
          }}
          onChange={(state) => setFilters({ ...filters, state })}
        />
      </Toolbar>
      <Panel flush>
        <div className="ax-table xl" data-dsui-scroll>
          {visible.map((item) => {
            const state = states[item.state];
            const expanded = open === item.name;
            return (
              <Fragment key={item.name}>
                <div className="ax-tr ax-tr-static">
                  <button
                    type="button"
                    className="xl-open"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? "" : item.name)}
                  >
                    <Glyph name={expanded ? "down" : "right"} size={13} />
                    <strong>{item.name}</strong>
                    <span>{item.description}</span>
                  </button>
                  <Pill
                    tone={state?.tone ?? "none"}
                    label={state?.label ?? item.state}
                  />
                  <span className="ax-row-actions">{item.action}</span>
                </div>
                {expanded ? (
                  <div className="xl-details">
                    {item.facts.length ? (
                      <dl>
                        {item.facts.map(([label, value]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                    {item.more}
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty filtered onClear={() => setFilters({ text: "", state: "" })} />
        )}
      </Panel>
    </>
  );
}
