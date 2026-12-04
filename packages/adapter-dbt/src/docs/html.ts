/*
 * The documentation as one HTML file that opens without DSUI or a server. It
 * holds no script, run result or error, and SQL and statistics only on request.
 */
import type { DocResource, Docs } from "./model.js";
import { blocksOf, readmeOf, sizeOf, TYPE_LABELS } from "./shared.js";

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ] as string,
  );

const inline = (line: string) =>
  escapeHtml(line)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>");

/** Headings, lists, fenced code and paragraphs; raw HTML stays text. */
export const markdown = (source: string) =>
  blocksOf(source)
    .map((block) => {
      if (block.kind === "code")
        return `<pre>${escapeHtml(block.lines.join("\n"))}</pre>`;
      if (block.kind === "heading")
        return `<h4>${inline(block.lines[0] ?? "")}</h4>`;
      if (block.kind === "list")
        return `<ul>${block.lines.map((line) => `<li>${inline(line)}</li>`).join("")}</ul>`;
      return `<p>${inline(block.lines.join(" "))}</p>`;
    })
    .join("");

const anchor = (key: string) => key.replace(/[^A-Za-z0-9_.-]/g, "-");

export interface ExportOptions {
  /** Only this resource, rather than the whole project. */
  only?: string;
  /** SQL by resource key, when it is to be included. */
  sql?: ReadonlyMap<string, { raw: string; compiled: string }>;
  statistics?: boolean;
}

function section(item: DocResource, docs: Docs, options: ExportOptions) {
  const byKey = new Map(docs.resources.map((other) => [other.key, other]));
  const names = (keys: readonly string[]) =>
    keys
      .map((key) => byKey.get(key))
      .filter((other): other is DocResource => Boolean(other))
      .map((other) =>
        options.only
          ? escapeHtml(other.name)
          : `<a href="#${anchor(other.key)}">${escapeHtml(other.name)}</a>`,
      )
      .join(", ");
  const facts: [string, string][] = [];
  const fact = (name: string, value: string) => {
    if (value) facts.push([name, value]);
  };
  fact("Relation", escapeHtml(item.relation));
  fact("File", escapeHtml(item.path));
  fact("Materialized", escapeHtml(item.materialized));
  fact("Access", escapeHtml(item.access));
  fact("Contract", item.contract ? "Enforced" : "");
  fact("Constraints", item.constraints.map(escapeHtml).join("<br>"));
  const group = docs.groups.find((other) => other.name === item.group);
  fact("Group", escapeHtml(group?.owner ?? ""));
  if (item.exposure) {
    fact("Type", escapeHtml(item.exposure.type));
    fact("Maturity", escapeHtml(item.exposure.maturity));
    fact("Owner", escapeHtml(item.exposure.owner.name));
    // Only a web address becomes a link: a manifest can hold any text.
    fact(
      "Address",
      /^https?:\/\//i.test(item.exposure.url)
        ? `<a href="${escapeHtml(item.exposure.url)}">${escapeHtml(item.exposure.url)}</a>`
        : escapeHtml(item.exposure.url),
    );
  }
  for (const [name, value] of item.metric?.definition ?? [])
    fact(escapeHtml(name), escapeHtml(value));
  if (options.statistics && item.stats) {
    fact("Rows", item.stats.rows?.toLocaleString("en") ?? "");
    fact(
      "Size",
      item.stats.bytes === undefined ? "" : sizeOf(item.stats.bytes),
    );
  }
  for (const [name, value] of item.meta)
    fact(escapeHtml(name), escapeHtml(value));
  fact("Tags", item.tags.map(escapeHtml).join(", "));
  fact("Depends on", names(item.deps));
  fact(
    "Used by",
    names(
      docs.resources
        .filter((other) => other.deps.includes(item.key))
        .map((other) => other.key),
    ),
  );
  const columns = item.columns.length
    ? `<table><thead><tr><th>Column</th><th>Type</th><th>Description</th><th>Tests</th></tr></thead><tbody>${item.columns
        .map(
          (column) =>
            `<tr><td><code>${escapeHtml(column.name)}</code></td><td>${escapeHtml(column.type)}</td><td>${markdown(column.description)}</td><td>${item.tests
              .filter((test) => test.column === column.name)
              .map((test) => escapeHtml(test.kind))
              .join(", ")}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : "";
  const sql = options.sql?.get(item.key);
  const code = sql
    ? [
        ["SQL as written", sql.raw],
        ["Compiled SQL", sql.compiled],
      ]
        .filter(([, source]) => source)
        .map(
          ([title, source]) =>
            `<details><summary>${title}</summary><pre>${escapeHtml(source ?? "")}</pre></details>`,
        )
        .join("")
    : "";
  return `<section id="${anchor(item.key)}"><h2>${escapeHtml(item.metric?.label ?? item.name)} <small>${TYPE_LABELS[item.type][0]}</small></h2>${
    item.description
      ? markdown(item.description)
      : "<p><em>No description</em></p>"
  }<dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>${columns}${code}</section>`;
}

const STYLE = `:root{color-scheme:light dark;--line:#8884}
body{margin:0 auto;max-width:960px;padding:24px 16px 80px;font:14px/1.6 system-ui,sans-serif}
h1{margin-bottom:0}h2{margin-top:40px;padding-top:20px;border-top:1px solid var(--line);overflow-wrap:anywhere}
small{font-weight:400;opacity:.65;font-size:12px}code,pre{font-family:ui-monospace,monospace;font-size:12.5px}
pre{overflow:auto;padding:12px;border:1px solid var(--line);border-radius:8px}
table{width:100%;border-collapse:collapse;display:block;overflow-x:auto}th,td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}td p{margin:0}
dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}dt{opacity:.65;font-size:12px}dd{margin:0;overflow-wrap:anywhere}
nav ul{columns:240px;padding-left:18px}nav li{overflow-wrap:anywhere}`;

export function docsHtml(docs: Docs, options: ExportOptions = {}): string {
  const resources = options.only
    ? docs.resources.filter((item) => item.key === options.only)
    : docs.resources;
  if (options.only && !resources.length)
    throw new Error("That page is not in the documentation.");
  const readme = readmeOf(docs.overview, docs.projectName);
  const title = options.only
    ? (resources[0]?.name ?? docs.projectName)
    : readme.title;
  const index = options.only
    ? ""
    : `${markdown([readme.lead, readme.rest].join("\n\n"))}<nav>${(
        Object.keys(TYPE_LABELS) as DocResource["type"][]
      )
        .map((type) => {
          const own = resources.filter((item) => item.type === type);
          return own.length
            ? `<h3>${TYPE_LABELS[type][1]}</h3><ul>${own.map((item) => `<li><a href="#${anchor(item.key)}">${escapeHtml(item.name)}</a></li>`).join("")}</ul>`
            : "";
        })
        .join("")}</nav>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><header><h1>${escapeHtml(title)}</h1><small>${escapeHtml(docs.projectName)} · generated ${escapeHtml(docs.generatedAt)}</small></header>${index}${resources.map((item) => section(item, docs, options)).join("")}</body></html>`;
}
