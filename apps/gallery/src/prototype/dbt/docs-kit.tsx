/* What the documentation's pages share: addresses, search and names as links. */
import { type ReactNode, useState } from "react";
import { Glyph } from "../shared/glyphs";
import { KindMark } from "../shared/kind";
import { go } from "../shared/ui";
import { docOf, groups, macros } from "./docs-data";
import { ResourceMark, types } from "./parts";
import { type Resource, resources } from "./project";

/** A folder's slash would end the address's segment, so it travels as "~". */
export const docsPath = (id: string) =>
  id ? `/docs/${id.replaceAll("/", "~")}` : "/docs";

export interface Entry {
  id: string;
  name: string;
  icon: ReactNode;
}

export const entry = (item: Resource): Entry => ({
  id: item.key,
  name: item.name,
  icon: <ResourceMark item={item} size={18} />,
});

export const macroEntries: Entry[] = macros.map((macro) => ({
  id: `macro.${macro.name}`,
  name: macro.name,
  icon: <KindMark kind="jinja" size={15} />,
}));

export const groupEntries: Entry[] = groups.map((group) => ({
  id: `group.${group.name}`,
  name: group.owner,
  icon: <Glyph name="folder" size={14} />,
}));

/** Names, column names and descriptions, as dbt's own search reads them. */
function search(text: string): (Entry & { why: string })[] {
  const wanted = text.toLowerCase().trim();
  const found = resources.flatMap((item) => {
    if (item.name.toLowerCase().includes(wanted))
      return [{ ...entry(item), why: types[item.type][0], rank: 0 }];
    const column = item.columns.find((other) => other.name.includes(wanted));
    if (column)
      return [{ ...entry(item), why: `Column ${column.name}`, rank: 1 }];
    return docOf(item).toLowerCase().includes(wanted)
      ? [{ ...entry(item), why: "In its description", rank: 2 }]
      : [];
  });
  return [
    ...found.sort((a, b) => a.rank - b.rank),
    ...macroEntries
      .filter((item) => item.name.includes(wanted))
      .map((item) => ({ ...item, why: "Macro" })),
  ];
}

const SHOWN = 30;

/**
 * Search with its results under it. The arrows choose and Enter opens, so the
 * keyboard never has to leave the field.
 */
export function DocsSearch({
  large = false,
  children,
}: {
  large?: boolean;
  /** Shown while nothing is typed. */
  children?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const results = text.trim() ? search(text) : undefined;
  const shown = results?.slice(0, SHOWN) ?? [];
  const move = (step: number) => {
    const next = Math.max(0, Math.min(shown.length - 1, active + step));
    setActive(next);
    document
      .querySelector(`[data-result="${next}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="db-search" data-large={large}>
      <label className="ax-search">
        <Glyph name="search" size={large ? 18 : 15} />
        <input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setText("");
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              move(event.key === "ArrowDown" ? 1 : -1);
            }
            const chosen = shown[active];
            if (event.key === "Enter" && chosen) go(docsPath(chosen.id));
          }}
          placeholder={
            large
              ? "Search models, columns, metrics and descriptions"
              : "Search names, text, columns"
          }
          aria-label="Search documentation"
        />
        {text ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setText("")}
          >
            <Glyph name="close" size={13} />
          </button>
        ) : null}
      </label>
      {results ? (
        <div className="db-results" data-dsui-scroll>
          {shown.map((item, index) => (
            <button
              type="button"
              key={item.id}
              data-result={index}
              data-active={index === active}
              aria-label={`${item.name}, ${item.why}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => go(docsPath(item.id))}
            >
              {item.icon}
              <span>
                <strong>{item.name}</strong>
                <small>{item.why}</small>
              </span>
            </button>
          ))}
          {results.length > SHOWN ? (
            <p>{results.length - SHOWN} more. Type more to narrow.</p>
          ) : null}
          {results.length ? null : <p>Nothing matches “{text}”.</p>}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/** A name in a description, linked when it names something in the project. */
export function nameLink(name: string): ReactNode {
  const item =
    resources.find((other) => other.name === name && other.type !== "source") ??
    resources.find((other) => other.name === name);
  if (!item) return undefined;
  return (
    <button
      type="button"
      className="db-ref"
      onClick={() => go(docsPath(item.key))}
    >
      <ResourceMark item={item} size={15} />
      {name}
    </button>
  );
}
