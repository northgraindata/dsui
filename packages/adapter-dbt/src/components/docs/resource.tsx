/* One resource's documentation: what it means, where it sits, what is in it. */
import { copyText } from "@northgraindata/dsui-adapter-sdk/components/ui/clipboard";
import { Button } from "@northgraindata/dsui-ui";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import type { DocResource } from "../../docs/model";
import { sizeOf, TYPE_LABELS } from "../../docs/shared";
import { Brand, Markdown, ResourceMark, useDocs } from "./kit";
import { BrandMark, Glyph } from "./marks";
import { docsPath } from "./project";
import { Source } from "./source";
import { stamp } from "./time";

export const lineagePath = (key: string) =>
  `/catalog/${encodeURIComponent(key)}?tab=lineage`;

/** SQL is read only when someone asks to see it. */
function SqlOf({
  item,
  kind,
}: {
  item: DocResource;
  kind: "raw" | "compiled";
}) {
  const { sqlOf } = useDocs();
  const [code, setCode] = useState<{ raw: string; compiled: string }>();
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let active = true;
    sqlOf(item.key).then(
      (value) => active && setCode(value),
      (cause: unknown) =>
        active &&
        setFailed(cause instanceof Error ? cause.message : "Could not load"),
    );
    return () => {
      active = false;
    };
  }, [sqlOf, item.key]);
  if (failed) return <p className="db-missing">{failed}</p>;
  if (!code) return <p className="ax-muted">Reading the SQL…</p>;
  return code[kind] ? (
    <Source text={code[kind]} />
  ) : (
    <p className="ax-muted">
      {kind === "compiled"
        ? "dbt has not compiled it yet. Run dbt compile."
        : "It has no SQL."}
    </p>
  );
}

const ROW = 46;
const MOST = 5;

/** One step up and one step down, drawn as the graph would draw it. */
function Flow({ item }: { item: DocResource }) {
  const { index, go } = useDocs();
  const side = (keys: readonly string[]) => {
    const list = keys.flatMap((key) => index.byKey.get(key) ?? []);
    return list.length > MOST
      ? { shown: list.slice(0, MOST - 1), more: list.length - MOST + 1 }
      : { shown: list, more: 0 };
  };
  const up = side(item.deps);
  const down = side(index.downstream.get(item.key) ?? []);
  const rows = (part: ReturnType<typeof side>) =>
    part.shown.length + (part.more ? 1 : 0);
  const height = Math.max(1, rows(up), rows(down)) * ROW;
  const at = (index: number, count: number) =>
    height / 2 + (index - (count - 1) / 2) * ROW;
  const wires = (part: ReturnType<typeof side>, left: boolean) => (
    <svg
      viewBox={`0 0 40 ${height}`}
      width="40"
      height={height}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: rows(part) }, (_, row) => {
        const y = at(row, rows(part));
        const [a, b] = left ? [y, height / 2] : [height / 2, y];
        // biome-ignore lint/suspicious/noArrayIndexKey: one wire for each row
        return <path key={row} d={`M0 ${a}C20 ${a} 20 ${b} 40 ${b}`} />;
      })}
    </svg>
  );
  const column = (part: ReturnType<typeof side>, label: string) => (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div className="db-flow-side" aria-label={label} role="group">
      {part.shown.map((other) => (
        <button
          type="button"
          key={other.key}
          onClick={() => go(docsPath(other.key))}
        >
          <ResourceMark item={other} size={20} />
          <span title={other.name}>{other.name}</span>
        </button>
      ))}
      {part.more ? (
        <button type="button" onClick={() => go(lineagePath(item.key))}>
          <span>{part.more} more</span>
        </button>
      ) : null}
      {rows(part) ? null : (
        <small>
          {label === "Depends on" ? "No parents" : "Nothing uses it yet"}
        </small>
      )}
    </div>
  );
  return (
    <div className="db-mini" style={{ "--row": `${ROW}px` } as CSSProperties}>
      {column(up, "Depends on")}
      {wires(up, true)}
      <div className="db-mini-self">
        <ResourceMark item={item} size={24} />
        <strong title={item.name}>{item.name}</strong>
      </div>
      {wires(down, false)}
      {column(down, "Used by")}
    </div>
  );
}

const family = (type: string) =>
  /CHAR|TEXT|STRING/i.test(type)
    ? "text"
    : /NUM|INT|FLOAT|DEC|DOUBLE/i.test(type)
      ? "number"
      : /TIME|DATE/i.test(type)
        ? "time"
        : "other";

function ColumnRow({
  item,
  column,
}: {
  item: DocResource;
  column: DocResource["columns"][number];
}) {
  const { go } = useDocs();
  const own = item.tests.filter((test) => test.column === column.name);
  const key =
    own.some((test) => test.kind === "unique") &&
    own.some((test) => test.kind === "not_null");
  return (
    <li>
      <div>
        <button
          type="button"
          className="db-column-title"
          title="Copy the column name"
          onClick={() => copyText(column.name, "Column name")}
        >
          <code>{column.name}</code>
        </button>
        {column.type ? (
          <span className="db-datatype" data-family={family(column.type)}>
            {column.type}
          </span>
        ) : null}
        {key ? (
          <span className="db-key" title="dbt's primary key for this model">
            <Glyph name="check" size={11} />
            Key
          </span>
        ) : null}
        <span className="db-column-tests">
          {own.map((test) => (
            <button
              type="button"
              key={test.key}
              onClick={() => go(`/tests/${encodeURIComponent(test.key)}`)}
            >
              {test.kind}
            </button>
          ))}
        </span>
      </div>
      <p data-missing={!column.description}>
        {column.description || "No description"}
      </p>
    </li>
  );
}

function Section({
  id,
  title,
  aside,
  children,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={`doc-${id}`} className="db-doc-section">
      <header className="db-section-head">
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Rail({
  item,
  sections,
}: {
  item: DocResource;
  sections: [id: string, title: string][];
}) {
  const { index, go } = useDocs();
  const group = index.groups.find((other) => other.name === item.group);
  const owner = item.exposure?.owner;
  const facts: [string, ReactNode][] = [];
  if (owner?.name)
    facts.push([
      "Owner",
      owner.email ? (
        <a key="owner" className="ax-link" href={`mailto:${owner.email}`}>
          {owner.name}
        </a>
      ) : (
        owner.name
      ),
    ]);
  if (group)
    facts.push([
      "Group",
      <button
        key="group"
        type="button"
        className="ax-link"
        onClick={() => go(docsPath(`group.${group.name}`))}
      >
        {group.owner}
      </button>,
    ]);
  if (item.access) facts.push(["Access", item.access]);
  if (item.contract !== undefined)
    facts.push(["Contract", item.contract ? "Enforced" : "Not enforced"]);
  if (item.constraints.length)
    facts.push([
      "Constraints",
      item.constraints.map((line) => <code key={line}>{line}</code>),
    ]);
  if (item.path) facts.push(["File", <code key="file">{item.path}</code>]);
  facts.push(...item.meta);
  return (
    <aside className="db-rail">
      {sections.length > 1 ? (
        <nav aria-label="On this page">
          <h3>On this page</h3>
          {sections.map(([id, title]) => (
            <button
              type="button"
              key={id}
              onClick={() =>
                document
                  .getElementById(`doc-${id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            >
              {title}
            </button>
          ))}
        </nav>
      ) : null}
      <dl>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {item.tags.length ? (
        <div className="db-chips">
          {item.tags.map((tag) => (
            <button
              type="button"
              className="ax-chip-tag"
              key={tag}
              onClick={() => go(`/catalog?tag=${encodeURIComponent(tag)}`)}
            >
              {tag}
            </button>
          ))}
        </div>
      ) : null}
    </aside>
  );
}

function Hero({ item }: { item: DocResource }) {
  const { index } = useDocs();
  const { stats, exposure, metric, relation } = item;
  const brand = index.brandOf(item);
  const numbers: [string, string][] = [];
  if (stats?.rows !== undefined)
    numbers.push(["Rows", stats.rows.toLocaleString("en")]);
  if (stats?.bytes !== undefined) numbers.push(["Size", sizeOf(stats.bytes)]);
  if (stats?.modified) numbers.push(["Last altered", stamp(stats.modified)]);
  if (item.columns.length)
    numbers.push(
      ["Columns", String(item.columns.length)],
      ["Tests", String(item.tests.length)],
    );
  if (exposure?.type) numbers.push(["Type", exposure.type]);
  if (exposure?.maturity) numbers.push(["Maturity", exposure.maturity]);
  if (metric) numbers.push(["Metric type", metric.type], ...metric.definition);
  numbers.push([
    "Used by",
    String(index.downstream.get(item.key)?.length ?? 0),
  ]);
  // Only a web address becomes a link: a manifest can hold any text.
  const address = /^https?:\/\//i.test(exposure?.url ?? "")
    ? exposure?.url
    : undefined;
  return (
    <section className="db-doc-hero">
      <div className="db-doc-title">
        <ResourceMark item={item} size={52} />
        <div>
          <h1>{metric?.label ?? item.name}</h1>
          <span className="db-badges">
            <span>{TYPE_LABELS[item.type][0]}</span>
            {item.materialized ? <span>{item.materialized}</span> : null}
            {item.access === "public" ? (
              <span data-tone="good">public</span>
            ) : null}
            {item.contract ? (
              <span data-tone="good">contract enforced</span>
            ) : null}
          </span>
        </div>
      </div>
      {relation ? (
        <button
          type="button"
          className="db-relation"
          aria-label={`Copy ${relation}`}
          onClick={() => copyText(relation, "Relation")}
        >
          <Brand name={index.adapterType} size={14} />
          <code>{relation}</code>
          <Glyph name="copy" size={13} />
        </button>
      ) : null}
      {address ? (
        <a
          className="db-relation"
          href={address}
          target="_blank"
          rel="noreferrer"
        >
          {brand ? (
            <BrandMark brand={brand} size={14} />
          ) : (
            <Glyph name="external" size={13} />
          )}
          <code>{address}</code>
          <Glyph name="external" size={13} />
        </a>
      ) : null}
      <dl className="db-numbers">
        {numbers.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd title={value}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ResourceDoc({ item }: { item: DocResource }) {
  const { go } = useDocs();
  const [sql, setSql] = useState<"raw" | "compiled">();
  const [find, setFind] = useState("");
  const text = item.description;
  const { semantic } = item;
  const hasSql = ["model", "snapshot"].includes(item.type);
  const columns = item.columns.filter((column) =>
    column.name.toLowerCase().includes(find.toLowerCase()),
  );
  const sections: [string, string][] = [
    ["about", "Description"],
    ["lineage", "Lineage"],
    ...(semantic ? ([["semantic", "Semantics"]] as [string, string][]) : []),
    ...(item.columns.length
      ? ([["columns", "Columns"]] as [string, string][])
      : []),
    ...(hasSql ? ([["sql", "SQL"]] as [string, string][]) : []),
  ];
  return (
    <>
      <div className="db-article">
        <Hero item={item} />
        <section id="doc-about" className="db-doc-section db-prose">
          {text ? (
            <Markdown text={text} />
          ) : (
            <p className="db-missing">
              <Glyph name="alert" size={14} />
              No description. Add one under <code>description:</code> in its
              YAML.
            </p>
          )}
        </section>
        <Section
          id="lineage"
          title="Lineage"
          aside={
            <button
              type="button"
              className="ax-link"
              onClick={() => go(lineagePath(item.key))}
            >
              Open the full graph
            </button>
          }
        >
          <Flow item={item} />
        </Section>
        {semantic ? (
          <Section id="semantic" title="Semantics">
            <div className="db-doc-grid">
              {(["entities", "dimensions", "measures"] as const).map((part) => (
                <div className="db-box" key={part}>
                  <h3>{part[0]?.toUpperCase() + part.slice(1)}</h3>
                  {semantic[part].map(([name, detail]) => (
                    <p key={name}>
                      <code>{name}</code>
                      <small>{detail}</small>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </Section>
        ) : null}
        {item.columns.length ? (
          <Section
            id="columns"
            title={`Columns (${item.columns.length})`}
            aside={
              <label className="ax-search">
                <Glyph name="search" size={13} />
                <input
                  value={find}
                  onChange={(event) => setFind(event.target.value)}
                  placeholder="Find a column"
                  aria-label="Find a column"
                />
              </label>
            }
          >
            <ul className="db-columns">
              {columns.map((column) => (
                <ColumnRow key={column.name} item={item} column={column} />
              ))}
            </ul>
            {columns.length ? null : (
              <p className="ax-muted">No column matches.</p>
            )}
          </Section>
        ) : null}
        {hasSql ? (
          <Section
            id="sql"
            title="SQL"
            aside={
              sql ? (
                <span className="db-sql-buttons">
                  {(["raw", "compiled"] as const).map((kind) => (
                    <Button
                      key={kind}
                      size="small"
                      variant={sql === kind ? "secondary" : "ghost"}
                      aria-pressed={sql === kind}
                      onClick={() => setSql(kind)}
                    >
                      {kind === "raw" ? "As written" : "Compiled"}
                    </Button>
                  ))}
                  <Button
                    size="small"
                    variant="ghost"
                    onClick={() => setSql(undefined)}
                  >
                    Hide
                  </Button>
                </span>
              ) : null
            }
          >
            {sql ? (
              <SqlOf item={item} kind={sql} />
            ) : (
              <span className="db-sql-buttons">
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => setSql("raw")}
                >
                  Show as written
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => setSql("compiled")}
                >
                  Show compiled
                </Button>
              </span>
            )}
          </Section>
        ) : null}
      </div>
      <Rail item={item} sections={sections} />
    </>
  );
}
