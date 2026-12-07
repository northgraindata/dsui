/* What the documentation's pages share: navigation, search and names as links. */
import { copyText } from "@northgraindata/dsui-adapter-sdk/components/ui/clipboard";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { DocResource } from "../../docs/model";
import { blocksOf, TYPE_LABELS } from "../../docs/shared";
import { BrandMark, Glyph, TypeMark } from "./marks";
import { type DocsIndex, docsPath } from "./project";
import type { ExportDocs } from "./share";

export interface DocsContextValue {
  index: DocsIndex;
  go: (path: string) => void;
  /** The SQL of one resource, read when it is asked for. */
  sqlOf: (key: string) => Promise<{ raw: string; compiled: string }>;
  exportDocs: ExportDocs;
}

export const DocsContext = createContext<DocsContextValue | undefined>(
  undefined,
);

export function useDocs() {
  const value = useContext(DocsContext);
  if (!value) throw new Error("The documentation is not loaded.");
  return value;
}

export function ResourceMark({
  item,
  size,
}: {
  item: DocResource;
  size?: number;
}) {
  const { index } = useDocs();
  return <TypeMark type={item.type} size={size} brand={index.brandOf(item)} />;
}

/** The service's logo, or the plain mark of a folder or a link. */
export function Brand({ name, size }: { name?: string; size: number }) {
  return name ? <BrandMark brand={name} size={size} /> : null;
}

export interface Entry {
  id: string;
  name: string;
  icon: ReactNode;
}

export const entry = (item: DocResource): Entry => ({
  id: item.key,
  name: item.name,
  icon: <ResourceMark item={item} size={18} />,
});

/** Names, column names and descriptions, as dbt's own search reads them. */
function search(index: DocsIndex, text: string): (Entry & { why: string })[] {
  const wanted = text.toLowerCase().trim();
  const found = index.resources.flatMap((item) => {
    if (item.name.toLowerCase().includes(wanted))
      return [{ ...entry(item), why: TYPE_LABELS[item.type][0], rank: 0 }];
    const column = item.columns.find((other) =>
      other.name.toLowerCase().includes(wanted),
    );
    if (column)
      return [{ ...entry(item), why: `Column ${column.name}`, rank: 1 }];
    return item.description.toLowerCase().includes(wanted)
      ? [{ ...entry(item), why: "In its description", rank: 2 }]
      : [];
  });
  return [
    ...found.sort((a, b) => a.rank - b.rank),
    ...index.macros
      .filter((macro) => macro.name.toLowerCase().includes(wanted))
      .map((macro) => ({
        id: `macro.${macro.name}`,
        name: macro.name,
        icon: <Glyph name="code" size={15} />,
        why: "Macro",
      })),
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
  const { index, go } = useDocs();
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const results = text.trim() ? search(index, text) : undefined;
  const shown = results?.slice(0, SHOWN) ?? [];
  const move = (step: number, from: HTMLElement) => {
    const next = Math.max(0, Math.min(shown.length - 1, active + step));
    setActive(next);
    from
      .closest(".db-search")
      ?.querySelector(`[data-result="${next}"]`)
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
              move(event.key === "ArrowDown" ? 1 : -1, event.currentTarget);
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
          {shown.map((item, at) => (
            <button
              type="button"
              key={item.id}
              data-result={at}
              data-active={at === active}
              aria-label={`${item.name}, ${item.why}`}
              onMouseEnter={() => setActive(at)}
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

// The text never reorders, so a block's position is its identity.
const keyed = <T,>(items: T[]) =>
  items.map((value, at) => ({ value, key: `${at}` }));

/** Headings, lists, code and bold, with names linked. Raw HTML stays text. */
export function Markdown({ text }: { text: string }) {
  const { index, go } = useDocs();
  const link = (name: string) => {
    const item =
      index.resources.find(
        (other) => other.name === name && other.type !== "source",
      ) ?? index.resources.find((other) => other.name === name);
    return item ? (
      <button
        type="button"
        className="db-ref"
        onClick={() => go(docsPath(item.key))}
      >
        <ResourceMark item={item} size={15} />
        {name}
      </button>
    ) : undefined;
  };
  const inline = (line: string) =>
    keyed(line.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/)).map(({ value, key }) => {
      if (value.startsWith("**"))
        return <strong key={key}>{value.slice(2, -2)}</strong>;
      if (value.startsWith("`")) {
        const name = value.slice(1, -1);
        const drawn = link(name);
        return drawn ? (
          <span key={key}>{drawn}</span>
        ) : (
          <code key={key}>{name}</code>
        );
      }
      return value;
    });
  return (
    <div className="ax-markdown">
      {keyed(blocksOf(text)).map(({ value: block, key }) => {
        if (block.kind === "code")
          return <pre key={key}>{block.lines.join("\n")}</pre>;
        if (block.kind === "heading") {
          const Heading = block.level === 1 ? "h2" : "h3";
          return <Heading key={key}>{block.lines[0]}</Heading>;
        }
        if (block.kind === "list")
          return (
            <ul key={key}>
              {keyed(block.lines).map((line) => (
                <li key={line.key}>{inline(line.value)}</li>
              ))}
            </ul>
          );
        return <p key={key}>{inline(block.lines.join(" "))}</p>;
      })}
    </div>
  );
}
