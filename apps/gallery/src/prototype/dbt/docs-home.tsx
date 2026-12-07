/*
 * The documentation's front page: a way in by search, then what the project
 * holds, arranged the way data moves through it.
 */
import { Button } from "@northgraindata/dsui-ui";
import { Fragment, type ReactNode } from "react";
import { Art } from "../shared/art";
import { Glyph } from "../shared/glyphs";
import { KindMark, kindLabel } from "../shared/kind";
import { Markdown } from "../shared/markdown";
import { stamp } from "../shared/time";
import { go } from "../shared/ui";
import { brandOf, brandOfAll } from "./brands";
import {
  coverage,
  exposureDetails,
  generatedAt,
  groups,
  macros,
  metrics,
  overview,
  projectName,
} from "./docs-data";
import { DocsSearch, docsPath, nameLink } from "./docs-kit";
import { type Layers, layersOf } from "./layers";
import { ResourceMark, TypeMark, types } from "./parts";
import {
  folders,
  type Resource,
  type ResourceType,
  reach,
  resourceByKey,
  resources,
} from "./project";
import { readmeOf } from "./readme";

const ofType = (type: ResourceType) =>
  resources.filter((item) => item.type === type);

const topOf = (item: Resource) => item.group.split("/")[0] ?? "";

const layers = () =>
  layersOf(
    ofType("model").map((item) => ({
      key: item.key,
      folder: topOf(item),
      deps: item.deps,
    })),
  );

function Stage({
  title,
  count,
  mark,
  links,
}: {
  title: string;
  count: number;
  mark: ReactNode;
  links: [label: string, id: string, count: number, brand?: string][];
}) {
  return (
    <section className="db-stage">
      <header>
        {mark}
        <strong>{title}</strong>
        <b>{count}</b>
      </header>
      {links.map(([label, id, size, brand]) => (
        <button type="button" key={id} onClick={() => go(docsPath(id))}>
          {brand ? <KindMark kind={brand} size={14} /> : <i />}
          <span title={label}>{label}</span>
          <small>{size}</small>
        </button>
      ))}
    </section>
  );
}

/** One folder of models, with the folders inside it. */
function FolderStage({ top }: { top: string }) {
  const items = ofType("model").filter((item) => topOf(item) === top);
  return (
    <Stage
      title={top || "models"}
      count={items.length}
      mark={<TypeMark type="model" size={22} />}
      links={folders
        .filter((folder) => items.some((item) => item.group === folder))
        .map((folder) => {
          const own = items.filter((item) => item.group === folder);
          return [
            folder.split("/")[1] ?? folder,
            `folder.${folder}`,
            own.length,
            brandOfAll(own.map((item) => item.key)),
          ];
        })}
    />
  );
}

function Flow({ found }: { found: Layers }) {
  const sources = ofType("source");
  const names = [
    ...new Set(sources.map((item) => item.name.split(".")[0] as string)),
  ];
  const sourceStage = sources.length ? (
    <Stage
      title="Sources"
      count={sources.length}
      mark={<TypeMark type="source" size={22} />}
      links={names.map((name) => {
        const own = sources.filter((item) => item.name.startsWith(`${name}.`));
        return [
          name,
          `folder.sources/${name}`,
          own.length,
          brandOfAll(own.map((item) => item.key)),
        ];
      })}
    />
  ) : null;
  const uses = (["metric", "semantic_model", "exposure"] as const).filter(
    (type) => ofType(type).length,
  );
  const useStage = uses.length ? (
    <Stage
      title="In use"
      count={ofType("metric").length + ofType("exposure").length}
      mark={<TypeMark type="exposure" size={22} />}
      links={uses.map((type) => [
        types[type][1],
        `type.${type}`,
        ofType(type).length,
      ])}
    />
  ) : null;
  // Without one direction between folders, an arrow would claim what is not so.
  if (!found.ordered)
    return (
      <div className="db-flow db-flow-grid">
        {sourceStage}
        {found.steps.flat().map((top) => (
          <FolderStage key={top} top={top} />
        ))}
        {useStage}
      </div>
    );
  const columns = (
    [
      ["sources", sourceStage],
      ...found.steps.map((step): [string, ReactNode] => [
        step.join(),
        step.map((top) => <FolderStage key={top} top={top} />),
      ]),
      ["uses", useStage],
    ] as [string, ReactNode][]
  ).filter(([, content]) => content);
  return (
    <div className="db-flow" data-dsui-scroll>
      {columns.map(([id, content], index) => (
        <Fragment key={id}>
          {index ? (
            <span className="db-flow-arrow" aria-hidden="true">
              <Glyph name="arrow" size={16} />
            </span>
          ) : null}
          <div className="db-flow-step">{content}</div>
        </Fragment>
      ))}
    </div>
  );
}

function Exposures() {
  return (
    <div className="db-cards">
      {ofType("exposure").map((item) => {
        const detail = exposureDetails[item.name];
        const brand = brandOf(item);
        const models = [...reach([item.key], "up")].filter(
          (key) => resourceByKey.get(key)?.type === "model",
        ).length;
        return (
          <button
            type="button"
            className="db-card"
            key={item.key}
            onClick={() => go(docsPath(item.key))}
          >
            <span className="db-card-top">
              <span className="db-card-logo">
                {brand ? (
                  <KindMark kind={brand} size={22} />
                ) : (
                  <Glyph name="external" size={18} />
                )}
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {brand ? `${kindLabel(brand)} ` : ""}
                  {detail?.type}
                </small>
              </span>
            </span>
            <p>{item.description}</p>
            <span className="db-card-foot">
              <b className="ax-chip-tag">{detail?.maturity} maturity</b>
              <small>Built on {models} models</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Metrics() {
  return (
    <div className="db-cards db-cards-small">
      {ofType("metric").map((item) => {
        const metric = metrics[item.name];
        return (
          <button
            type="button"
            className="db-card"
            key={item.key}
            onClick={() => go(docsPath(item.key))}
          >
            <span className="db-card-top">
              <ResourceMark item={item} size={24} />
              <span>
                <strong>{metric?.label ?? item.name}</strong>
                <small>{metric?.type} metric</small>
              </span>
            </span>
            <p>{item.description}</p>
            <code>
              {metric?.definition[0]?.[0]}: {metric?.definition[0]?.[1]}
            </code>
          </button>
        );
      })}
    </div>
  );
}

function Ring({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  const share = total ? done / total : 0;
  const around = 2 * Math.PI * 26;
  return (
    <div className="db-ring">
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <circle cx="32" cy="32" r="26" />
        <circle
          cx="32"
          cy="32"
          r="26"
          strokeDasharray={`${share * around} ${around}`}
          transform="rotate(-90 32 32)"
        />
        <text x="32" y="36">
          {Math.round(share * 100)}%
        </text>
      </svg>
      <span>
        <strong>{label}</strong>
        <small>
          {done} of {total} described
        </small>
      </span>
    </div>
  );
}

function Heading({ children, aside }: { children: string; aside?: ReactNode }) {
  return (
    <header className="db-section-head">
      <h2>{children}</h2>
      {aside}
    </header>
  );
}

export function DocsHome({ onShare }: { onShare: () => void }) {
  const text = readmeOf(overview, projectName);
  const found = coverage();
  const shape = layers();
  return (
    <div className="db-article db-home">
      <section className="db-hero">
        <div className="db-hero-top">
          <small>
            {projectName} · generated {stamp(generatedAt)}
          </small>
          <Button onClick={onShare}>
            <Glyph name="link" />
            Share
          </Button>
        </div>
        <Art name="docs" size={76} />
        <h1>{text.title}</h1>
        {text.lead ? <p>{text.lead}</p> : null}
        <DocsSearch large />
        <div className="db-hero-chips">
          {(["model", "source", "metric", "exposure"] as const)
            .filter((type) => ofType(type).length)
            .map((type) => (
              <button
                type="button"
                key={type}
                onClick={() => go(docsPath(`type.${type}`))}
              >
                <TypeMark type={type} size={18} />
                <b>{ofType(type).length}</b>
                {types[type][1].toLowerCase()}
              </button>
            ))}
          {macros[0] ? (
            <button
              type="button"
              onClick={() => go(docsPath(`macro.${macros[0]?.name}`))}
            >
              <KindMark kind="jinja" size={15} />
              Macros
            </button>
          ) : null}
        </div>
      </section>

      <Heading>
        {shape.ordered ? "How data flows" : "What is in the project"}
      </Heading>
      <Flow found={shape} />

      {ofType("exposure").length ? (
        <>
          <Heading
            aside={
              <button
                type="button"
                className="ax-link"
                onClick={() => go(docsPath("type.exposure"))}
              >
                All exposures
              </button>
            }
          >
            What people use
          </Heading>
          <Exposures />
        </>
      ) : null}

      {ofType("metric").length ? (
        <>
          <Heading
            aside={
              ofType("semantic_model").length ? (
                <button
                  type="button"
                  className="ax-link"
                  onClick={() => go(docsPath("type.semantic_model"))}
                >
                  Semantic models
                </button>
              ) : null
            }
          >
            Metrics
          </Heading>
          <Metrics />
        </>
      ) : null}

      <div className="db-about">
        {text.rest ? (
          <section className="db-prose">
            <Markdown text={text.rest} code={nameLink} />
          </section>
        ) : null}
        <aside>
          <section className="db-box">
            <h3>Coverage</h3>
            <Ring
              done={found.resources[0]}
              total={found.resources[1]}
              label="Resources"
            />
            <Ring
              done={found.columns[0]}
              total={found.columns[1]}
              label="Columns"
            />
            <div className="db-undocumented">
              {found.undocumented.length ? (
                <small>{found.undocumented.length} without a description</small>
              ) : null}
              {found.undocumented.slice(0, 5).map((item) => (
                <button
                  type="button"
                  key={item.key}
                  onClick={() => go(docsPath(item.key))}
                >
                  <ResourceMark item={item} size={18} />
                  <span title={item.name}>{item.name}</span>
                </button>
              ))}
            </div>
          </section>
          {groups.length ? (
            <section className="db-box">
              <h3>Teams</h3>
              {groups.map((group) => (
                <button
                  type="button"
                  className="db-team"
                  key={group.name}
                  onClick={() => go(docsPath(`group.${group.name}`))}
                >
                  <span className="ax-avatar">{group.owner.slice(0, 2)}</span>
                  <span>
                    <strong>{group.owner}</strong>
                    <small>
                      {
                        resources.filter((item) => item.owner === group.name)
                          .length
                      }{" "}
                      resources
                    </small>
                  </span>
                  <Glyph name="right" size={13} />
                </button>
              ))}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
