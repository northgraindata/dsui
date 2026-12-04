/*
 * The documentation `dbt docs generate` describes, laid out to be read and
 * shared. It says what the data means; how it last ran stays in the catalog.
 */
import { Button } from "@northgraindata/dsui-ui";
import { Fragment, useState } from "react";
import type { DocResource } from "../../docs/model";
import { TYPE_LABELS } from "../../docs/shared";
import { DocsHome } from "./home";
import {
  Brand,
  DocsSearch,
  type Entry,
  entry,
  Markdown,
  ResourceMark,
  useDocs,
} from "./kit";
import { Glyph, TypeMark } from "./marks";
import { type DocsIndex, docsPath } from "./project";
import { ResourceDoc } from "./resource";
import { ShareDocs } from "./share";
import { Source } from "./source";

interface Branch {
  title: string;
  type?: DocResource["type"];
  folders: [folder: string, entries: Entry[]][];
}

function branchesOf(index: DocsIndex): Branch[] {
  const models = index.ofType("model");
  return [
    {
      title: "Models",
      type: "model",
      folders: index.folders
        .map(
          (folder) =>
            [
              folder,
              models.filter((item) => item.folder === folder).map(entry),
            ] as [string, Entry[]],
        )
        .filter(([, list]) => list.length),
    },
    ...(
      [
        "source",
        "seed",
        "snapshot",
        "metric",
        "semantic_model",
        "exposure",
      ] as const
    ).map(
      (type): Branch => ({
        title: TYPE_LABELS[type][1],
        type,
        folders: [["", index.ofType(type).map(entry)]],
      }),
    ),
    {
      title: "Macros",
      folders: [
        [
          "",
          index.macros.map((macro) => ({
            id: `macro.${macro.name}`,
            name: macro.name,
            icon: <Glyph name="code" size={15} />,
          })),
        ],
      ],
    },
    {
      title: "Groups",
      folders: [
        [
          "",
          index.groups.map((group) => ({
            id: `group.${group.name}`,
            name: group.owner,
            icon: <Glyph name="folder" size={14} />,
          })),
        ],
      ],
    },
  ];
}

function Tree({ selected }: { selected: string }) {
  const { index, go } = useDocs();
  const branches = branchesOf(index);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    const first = new Set<string>();
    const item = index.byKey.get(selected);
    for (const branch of branches)
      for (const [folder, entries] of branch.folders)
        if (
          entries.some((other) => other.id === selected) ||
          selected === `folder.${folder}` ||
          (branch.type && selected === `type.${branch.type}`) ||
          (item && branch.type === item.type)
        ) {
          first.add(branch.title);
          if (!item || item.folder === folder)
            first.add(`${branch.title}/${folder}`);
        }
    return first;
  });
  const toggle = (id: string) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    setOpen(next);
  };
  const link = (item: Entry) => (
    <button
      type="button"
      key={item.id}
      className="db-tree-item"
      aria-current={item.id === selected ? "page" : undefined}
      title={item.name}
      onClick={() => go(docsPath(item.id))}
    >
      {item.icon}
      <span>{item.name}</span>
    </button>
  );
  return (
    <nav className="db-tree" aria-label="Documentation">
      <DocsSearch>
        <div data-dsui-scroll>
          <button
            type="button"
            className="db-tree-item"
            onClick={() => go("/docs")}
          >
            <Glyph name="left" size={14} />
            <span>Documentation home</span>
          </button>
          {branches
            .filter((branch) => branch.folders.some(([, list]) => list.length))
            .map((branch) => (
              <section key={branch.title}>
                <button
                  type="button"
                  className="db-tree-head"
                  aria-expanded={open.has(branch.title)}
                  onClick={() => toggle(branch.title)}
                >
                  {branch.type ? (
                    <TypeMark type={branch.type} size={18} />
                  ) : (
                    <span className="db-tree-glyph">
                      <Glyph
                        name={branch.title === "Macros" ? "code" : "folder"}
                        size={13}
                      />
                    </span>
                  )}
                  {branch.title}
                  <small>
                    {branch.folders.reduce(
                      (sum, [, entries]) => sum + entries.length,
                      0,
                    )}
                  </small>
                  <Glyph
                    name={open.has(branch.title) ? "down" : "right"}
                    size={12}
                  />
                </button>
                {open.has(branch.title) ? (
                  <div className="db-tree-branch">
                    {branch.folders.map(([folder, entries]) =>
                      folder ? (
                        <Fragment key={folder}>
                          <button
                            type="button"
                            className="db-tree-folder"
                            aria-expanded={open.has(
                              `${branch.title}/${folder}`,
                            )}
                            onClick={() => toggle(`${branch.title}/${folder}`)}
                          >
                            <Glyph
                              name={
                                open.has(`${branch.title}/${folder}`)
                                  ? "down"
                                  : "right"
                              }
                              size={11}
                            />
                            <span>{folder}</span>
                            <Brand
                              name={index.brandOfAll(
                                entries.flatMap(
                                  (other) => index.byKey.get(other.id) ?? [],
                                ),
                              )}
                              size={13}
                            />
                            <small>{entries.length}</small>
                          </button>
                          {open.has(`${branch.title}/${folder}`) ? (
                            <div className="db-tree-branch">
                              {entries.map(link)}
                            </div>
                          ) : null}
                        </Fragment>
                      ) : (
                        entries.map(link)
                      ),
                    )}
                  </div>
                ) : null}
              </section>
            ))}
        </div>
      </DocsSearch>
    </nav>
  );
}

/** A folder's or a type's resources, each with what it says about itself. */
function Listing({
  title,
  kind,
  items,
}: {
  title: string;
  kind: string;
  items: readonly DocResource[];
}) {
  const { go } = useDocs();
  return (
    <div className="db-article">
      <header className="db-listing-head">
        <h1>{title}</h1>
        <small>
          {items.length} {kind}
        </small>
      </header>
      <div className="db-listing">
        {items.map((item) => (
          <button
            type="button"
            key={item.key}
            onClick={() => go(docsPath(item.key))}
          >
            <ResourceMark item={item} size={28} />
            <span>
              <strong>{item.name}</strong>
              <small data-missing={!item.description}>
                {item.description.split("\n")[0] || "No description"}
              </small>
            </span>
            <Glyph name="right" size={13} />
          </button>
        ))}
      </div>
    </div>
  );
}

function listingOf(index: DocsIndex, id: string) {
  if (id.startsWith("folder.")) {
    const folder = id.slice("folder.".length);
    const items = index.resources.filter((item) => item.folder === folder);
    return items.length
      ? { title: folder, kind: "resources", items }
      : undefined;
  }
  if (id.startsWith("type.")) {
    const type = id.slice("type.".length) as DocResource["type"];
    return Object.hasOwn(TYPE_LABELS, type)
      ? {
          title: TYPE_LABELS[type][1],
          kind: "in this project",
          items: index.ofType(type),
        }
      : undefined;
  }
  return undefined;
}

export function Docs({
  id: address,
  service,
}: {
  id: string;
  /** The service's address inside DSUI, which a shared link starts with. */
  service: string;
}) {
  const { index, go } = useDocs();
  const id = address.replaceAll("~", "/");
  const [sharing, setSharing] = useState(false);
  const item = index.byKey.get(id);
  const macro = index.macros.find((other) => `macro.${other.name}` === id);
  const group = index.groups.find((other) => `group.${other.name}` === id);
  const listing = listingOf(index, id);
  const title = item?.name ?? macro?.name ?? group?.owner ?? index.projectName;
  const home = !(item || macro || group || listing);
  const trail = item
    ? ([
        [TYPE_LABELS[item.type][1], `type.${item.type}`],
        ...(item.type === "model" || item.type === "source"
          ? [[item.folder, `folder.${item.folder}`]]
          : []),
      ] as [string, string][])
    : [];
  return (
    <>
      {home ? (
        <DocsHome onShare={() => setSharing(true)} />
      ) : (
        <>
          <div className="db-docs-bar">
            <nav aria-label="Breadcrumb">
              <button type="button" onClick={() => go("/docs")}>
                Docs
              </button>
              {trail.map(([label, target]) => (
                <button
                  type="button"
                  key={target}
                  onClick={() => go(docsPath(target))}
                >
                  {label}
                </button>
              ))}
              <span aria-current="page">
                {item || macro || group ? title : (listing?.title ?? "")}
              </span>
            </nav>
            <span className="ax-grow" />
            {item ? (
              <Button
                variant="secondary"
                size="small"
                onClick={() => go(`/catalog/${encodeURIComponent(item.key)}`)}
              >
                <Glyph name="external" size={13} />
                Open in Catalog
              </Button>
            ) : null}
            <Button size="small" onClick={() => setSharing(true)}>
              <Glyph name="link" size={13} />
              Share
            </Button>
          </div>
          <div className="db-docs" data-rail={Boolean(item)}>
            <Tree key={`tree:${id}`} selected={id} />
            {item ? <ResourceDoc key={item.key} item={item} /> : null}
            {listing ? (
              <Listing
                title={listing.title}
                kind={listing.kind}
                items={listing.items}
              />
            ) : null}
            {macro ? (
              <div className="db-article">
                <header className="db-listing-head">
                  <h1>{macro.name}</h1>
                  <small>{macro.path}</small>
                </header>
                <div className="db-prose">
                  <Markdown text={macro.description} />
                </div>
                {macro.arguments.length ? (
                  <section className="db-doc-section">
                    <header className="db-section-head">
                      <h2>Arguments</h2>
                    </header>
                    <ul className="db-columns">
                      {macro.arguments.map(([name, type, description]) => (
                        <li key={name}>
                          <div>
                            <code>{name}</code>
                            {type ? (
                              <span className="db-datatype" data-family="other">
                                {type}
                              </span>
                            ) : null}
                          </div>
                          <p data-missing={!description}>
                            {description || "No description"}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                <Source text={macro.sql} />
              </div>
            ) : null}
            {group ? (
              <Listing
                title={group.owner}
                kind={group.email ? `resources · ${group.email}` : "resources"}
                items={index.resources.filter(
                  (other) => other.group === group.name,
                )}
              />
            ) : null}
          </div>
        </>
      )}
      {sharing ? (
        <ShareDocs
          page={
            home ? undefined : { name: title, id: address, item: item?.key }
          }
          service={service}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </>
  );
}
