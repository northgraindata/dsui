/*
 * The documentation `dbt docs generate` describes, laid out to be read and
 * shared. It says what the data means; how it last ran stays in the catalog.
 */
import { Button } from "@northgraindata/dsui-ui";
import { Fragment, useState } from "react";
import { Glyph } from "../shared/glyphs";
import { KindMark } from "../shared/kind";
import { Markdown } from "../shared/markdown";
import { Source } from "../shared/source";
import { go } from "../shared/ui";
import { brandOfAll } from "./brands";
import { docOf, groups, macros, projectName } from "./docs-data";
import { DocsHome } from "./docs-home";
import {
  DocsSearch,
  docsPath,
  type Entry,
  entry,
  groupEntries,
  macroEntries,
  nameLink,
} from "./docs-kit";
import { ResourceDoc } from "./docs-resource";
import { ResourceMark, resourcePath, TypeMark, types } from "./parts";
import {
  folders,
  type Resource,
  type ResourceType,
  resourceByKey,
  resources,
} from "./project";
import { ShareDocs } from "./share";

const ofType = (type: ResourceType) =>
  resources.filter((item) => item.type === type);

interface Branch {
  title: string;
  type?: ResourceType;
  folders: [folder: string, entries: Entry[]][];
}

const branches: Branch[] = [
  {
    title: "Models",
    type: "model",
    folders: folders
      .map(
        (folder) =>
          [
            folder,
            ofType("model")
              .filter((item) => item.group === folder)
              .map(entry),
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
      title: types[type][1],
      type,
      folders: [["", ofType(type).map(entry)]],
    }),
  ),
  { title: "Macros", folders: [["", macroEntries]] },
  { title: "Groups", folders: [["", groupEntries]] },
];

/** The service's logo on a folder that holds only its resources. */
function FolderBrand({ keys }: { keys: readonly string[] }) {
  const brand = brandOfAll(keys);
  return brand ? <KindMark kind={brand} size={13} /> : null;
}

function Tree({ selected }: { selected: string }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    const first = new Set<string>();
    const item = resourceByKey.get(selected);
    for (const branch of branches)
      for (const [folder, entries] of branch.folders)
        if (
          entries.some((other) => other.id === selected) ||
          selected === `folder.${folder}` ||
          (branch.type && selected === `type.${branch.type}`) ||
          (item && branch.type === item.type)
        ) {
          first.add(branch.title);
          if (!item || item.group === folder)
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
                      {branch.title === "Macros" ? (
                        <KindMark kind="jinja" size={13} />
                      ) : (
                        <Glyph name="folder" size={13} />
                      )}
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
                            <FolderBrand
                              keys={entries.map((other) => other.id)}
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
  items: readonly Resource[];
}) {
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
                {docOf(item).split("\n")[0] || "No description"}
              </small>
            </span>
            <Glyph name="right" size={13} />
          </button>
        ))}
      </div>
    </div>
  );
}

function listingOf(id: string) {
  if (id.startsWith("folder.")) {
    const folder = id.slice("folder.".length);
    return (
      <Listing
        title={folder}
        kind="resources"
        items={resources.filter((item) => item.group === folder)}
      />
    );
  }
  if (id.startsWith("type.")) {
    const type = id.slice("type.".length) as ResourceType;
    return types[type] ? (
      <Listing
        title={types[type][1]}
        kind="in this project"
        items={ofType(type)}
      />
    ) : null;
  }
  return null;
}

export function Docs({ id: address }: { id: string }) {
  const id = address.replaceAll("~", "/");
  const [sharing, setSharing] = useState(false);
  const item = resourceByKey.get(id);
  const macro = macros.find((other) => `macro.${other.name}` === id);
  const group = groups.find((other) => `group.${other.name}` === id);
  const listing = listingOf(id);
  const title = item?.name ?? macro?.name ?? group?.owner ?? projectName;
  const home = !(item || macro || group || listing);
  const trail = item
    ? ([
        [types[item.type][1], `type.${item.type}`],
        ...(item.type === "model" || item.type === "source"
          ? [[item.group, `folder.${item.group}`]]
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
                {item || macro || group ? title : ""}
              </span>
            </nav>
            <span className="ax-grow" />
            {item ? (
              <Button
                variant="secondary"
                size="small"
                onClick={() => go(resourcePath(item.key))}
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
            {listing}
            {macro ? (
              <div className="db-article">
                <header className="db-listing-head">
                  <h1>{macro.name}</h1>
                  <small>{macro.path}</small>
                </header>
                <div className="db-prose">
                  <Markdown text={macro.description} code={nameLink} />
                </div>
                <section className="db-doc-section">
                  <header className="db-section-head">
                    <h2>Arguments</h2>
                  </header>
                  <ul className="db-columns">
                    {macro.arguments.map(([name, type, description]) => (
                      <li key={name}>
                        <div>
                          <code>{name}</code>
                          <span className="db-datatype" data-family="other">
                            {type}
                          </span>
                        </div>
                        <p>{description}</p>
                      </li>
                    ))}
                  </ul>
                </section>
                <Source name="macro.sql" text={macro.sql} />
              </div>
            ) : null}
            {group ? (
              <Listing
                title={group.owner}
                kind={`resources · ${group.email}`}
                items={resources.filter((other) => other.owner === group.name)}
              />
            ) : null}
          </div>
        </>
      )}
      {sharing ? (
        <ShareDocs
          page={home ? undefined : { name: title, path: docsPath(id) }}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </>
  );
}
