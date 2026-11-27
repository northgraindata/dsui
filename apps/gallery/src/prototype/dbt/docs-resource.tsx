/* One resource's documentation: what it means, where it sits, what is in it. */
import { Button } from "@northgraindata/dsui-ui";
import { type CSSProperties, type ReactNode, useState } from "react";
import { Glyph } from "../shared/glyphs";
import { KindMark } from "../shared/kind";
import { Segments } from "../shared/list";
import { Markdown } from "../shared/markdown";
import { Source } from "../shared/source";
import { stamp } from "../shared/time";
import { go } from "../shared/ui";
import { brandOf } from "./brands";
import {
  adapterType,
  docOf,
  exposureDetails,
  governanceOf,
  groups,
  metaOf,
  metrics,
  semantics,
  sizeOf,
  statsOf,
} from "./docs-data";
import { docsPath, nameLink } from "./docs-kit";
import { copy, ResourceMark, resourcePath, testPath, types } from "./parts";
import {
  type Column,
  codeOf,
  downstream,
  type Resource,
  resourceByKey,
  testsOf,
} from "./project";

const ROW = 46;
const MOST = 5;

/** One step up and one step down, drawn as the graph would draw it. */
function Flow({ item }: { item: Resource }) {
  const side = (keys: readonly string[]) => {
    const list = keys.map((key) => resourceByKey.get(key) as Resource);
    return list.length > MOST
      ? { shown: list.slice(0, MOST - 1), more: list.length - MOST + 1 }
      : { shown: list, more: 0 };
  };
  const up = side(item.deps);
  const down = side(downstream.get(item.key) ?? []);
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
      {Array.from({ length: rows(part) }, (_, index) => {
        const y = at(index, rows(part));
        const [a, b] = left ? [y, height / 2] : [height / 2, y];
        // biome-ignore lint/suspicious/noArrayIndexKey: one wire for each row
        return <path key={index} d={`M0 ${a}C20 ${a} 20 ${b} 40 ${b}`} />;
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
        <button
          type="button"
          onClick={() => go(`${resourcePath(item.key)}?tab=Lineage`)}
        >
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
  /CHAR|TEXT|STRING/.test(type)
    ? "text"
    : /NUM|INT|FLOAT|DEC/.test(type)
      ? "number"
      : /TIME|DATE/.test(type)
        ? "time"
        : "other";

function ColumnRow({ item, column }: { item: Resource; column: Column }) {
  const own = testsOf(item.key).filter((test) => test.column === column.name);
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
          onClick={() => copy(column.name, "Column name")}
        >
          <code>{column.name}</code>
        </button>
        <span className="db-datatype" data-family={family(column.type)}>
          {column.type}
        </span>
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
              onClick={() => go(testPath(test.key))}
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
  item: Resource;
  sections: [id: string, title: string][];
}) {
  const group = groups.find((other) => other.name === item.owner);
  const governance = governanceOf(item);
  const meta = metaOf(item);
  const owner = exposureDetails[item.name]?.owner;
  const facts: [string, ReactNode][] = [
    ...(owner
      ? ([
          [
            "Owner",
            <a key="o" className="ax-link" href={`mailto:${owner.email}`}>
              {owner.name}
            </a>,
          ],
        ] as [string, ReactNode][])
      : []),
    ...(group
      ? [
          [
            "Group",
            <button
              key="g"
              type="button"
              className="ax-link"
              onClick={() => go(docsPath(`group.${group.name}`))}
            >
              {group.owner}
            </button>,
          ] as [string, ReactNode],
        ]
      : []),
    ...(governance
      ? ([
          ["Access", governance.access],
          ["Contract", governance.contract ? "Enforced" : "Not enforced"],
        ] as [string, ReactNode][])
      : []),
    ...(governance?.constraints.length
      ? [
          [
            "Constraints",
            governance.constraints.map((line) => (
              <code key={line}>{line}</code>
            )),
          ] as [string, ReactNode],
        ]
      : []),
    ["File", <code key="f">{item.path}</code>],
    ...meta.map(([name, value]) => [name, value] as [string, ReactNode]),
  ];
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
              onClick={() => go(`/catalog?tag=${tag}`)}
            >
              {tag}
            </button>
          ))}
        </div>
      ) : null}
    </aside>
  );
}

function Hero({ item }: { item: Resource }) {
  const stats = statsOf(item);
  const governance = governanceOf(item);
  const exposure = exposureDetails[item.name];
  const metric = item.type === "metric" ? metrics[item.name] : undefined;
  const brand = brandOf(item);
  const relation = item.database
    ? `${item.database}.${item.schema.toUpperCase()}.${item.name.split(".").at(-1)?.toUpperCase()}`
    : "";
  const numbers: [string, string][] = [
    ...(stats
      ? ([
          ["Rows", stats.rows.toLocaleString("en")],
          ["Size", sizeOf(stats.bytes)],
          ["Last altered", stamp(stats.modified)],
        ] as [string, string][])
      : []),
    ...(item.columns.length
      ? ([
          ["Columns", String(item.columns.length)],
          ["Tests", String(testsOf(item.key).length)],
        ] as [string, string][])
      : []),
    ...(exposure
      ? ([
          ["Type", exposure.type],
          ["Maturity", exposure.maturity],
        ] as [string, string][])
      : []),
    ...(metric
      ? ([["Metric type", metric.type], ...metric.definition] as [
          string,
          string,
        ][])
      : []),
    ["Used by", String((downstream.get(item.key) ?? []).length)],
  ];
  return (
    <section className="db-doc-hero">
      <div className="db-doc-title">
        <ResourceMark item={item} size={52} />
        <div>
          <h1>{metric?.label ?? item.name}</h1>
          <span className="db-badges">
            <span>{types[item.type][0]}</span>
            {item.materialized ? <span>{item.materialized}</span> : null}
            {governance?.access === "public" ? (
              <span data-tone="good">public</span>
            ) : null}
            {governance?.contract ? (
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
          onClick={() => copy(relation, "Relation")}
        >
          <KindMark kind={adapterType} size={14} />
          <code>{relation}</code>
          <Glyph name="copy" size={13} />
        </button>
      ) : null}
      {exposure ? (
        <a
          className="db-relation"
          href={exposure.url}
          target="_blank"
          rel="noreferrer"
        >
          {brand ? (
            <KindMark kind={brand} size={14} />
          ) : (
            <Glyph name="external" size={13} />
          )}
          <code>{exposure.url}</code>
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

export function ResourceDoc({ item }: { item: Resource }) {
  const code = codeOf(item);
  const [sql, setSql] = useState<"raw" | "compiled">();
  const [find, setFind] = useState("");
  const text = docOf(item);
  const semantic = semantics[item.name];
  const columns = item.columns.filter((column) =>
    column.name.includes(find.toLowerCase()),
  );
  const sections: [string, string][] = [
    ["about", "Description"],
    ["lineage", "Lineage"],
    ...(semantic ? ([["semantic", "Semantics"]] as [string, string][]) : []),
    ...(item.columns.length
      ? ([["columns", "Columns"]] as [string, string][])
      : []),
    ...(code ? ([["sql", "SQL"]] as [string, string][]) : []),
  ];
  return (
    <>
      <div className="db-article">
        <Hero item={item} />
        <section id="doc-about" className="db-doc-section db-prose">
          {text ? (
            <Markdown text={text} code={nameLink} />
          ) : (
            <p className="db-missing">
              <Glyph name="alert" size={14} />
              No description. Add one under <code>description:</code> in the
              model's YAML.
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
              onClick={() => go(`${resourcePath(item.key)}?tab=Lineage`)}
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
        {code ? (
          <Section
            id="sql"
            title="SQL"
            aside={
              sql ? (
                <span className="db-sql-buttons">
                  <Segments
                    label="SQL"
                    value={sql}
                    onChange={setSql}
                    options={[
                      { value: "raw", label: "As written" },
                      { value: "compiled", label: "Compiled" },
                    ]}
                  />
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
              <Source name="model.sql" text={code[sql]} />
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
