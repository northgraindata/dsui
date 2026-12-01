/*
 * The documentation's front page: a way in by search, then what the project
 * holds, arranged the way data moves through it.
 */
import { Button } from "@northgraindata/dsui-ui";
import { Fragment, type ReactNode } from "react";
import { art } from "../../art";
import type { DocResource } from "../../docs/model";
import {
  coverage,
  type Layers,
  layersOf,
  readmeOf,
  TYPE_LABELS,
} from "../../docs/shared";
import { DocsSearch, Markdown, ResourceMark, useDocs } from "./kit";
import { BrandMark, brandLabel, Glyph, TypeMark } from "./marks";
import { docsPath } from "./project";
import { stamp } from "./time";

const topOf = (item: DocResource) => item.folder.split("/")[0] ?? "";
const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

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
  const { go } = useDocs();
  return (
    <section className="db-stage">
      <header>
        {mark}
        <strong>{title}</strong>
        <b>{count}</b>
      </header>
      {links.map(([label, id, size, brand]) => (
        <button type="button" key={id} onClick={() => go(docsPath(id))}>
          {brand ? <BrandMark brand={brand} size={14} /> : <i />}
          <span title={label}>{label}</span>
          <small>{size}</small>
        </button>
      ))}
    </section>
  );
}

/** One folder of models, with the folders inside it. */
function FolderStage({ top }: { top: string }) {
  const { index } = useDocs();
  const items = index.ofType("model").filter((item) => topOf(item) === top);
  return (
    <Stage
      title={top || "models"}
      count={items.length}
      mark={<TypeMark type="model" size={22} />}
      links={index.folders
        .filter((folder) => items.some((item) => item.folder === folder))
        .map((folder) => {
          const own = items.filter((item) => item.folder === folder);
          return [
            folder.split("/")[1] ?? folder,
            `folder.${folder}`,
            own.length,
            index.brandOfAll(own),
          ];
        })}
    />
  );
}

function Flow({ found }: { found: Layers }) {
  const { index } = useDocs();
  const sources = index.ofType("source");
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
          index.brandOfAll(own),
        ];
      })}
    />
  ) : null;
  const uses = (["metric", "semantic_model", "exposure"] as const).filter(
    (type) => index.ofType(type).length,
  );
  const useStage = uses.length ? (
    <Stage
      title="In use"
      count={index.ofType("metric").length + index.ofType("exposure").length}
      mark={<TypeMark type="exposure" size={22} />}
      links={uses.map((type) => [
        TYPE_LABELS[type][1],
        `type.${type}`,
        index.ofType(type).length,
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
  const { index, go } = useDocs();
  return (
    <div className="db-cards">
      {index.ofType("exposure").map((item) => {
        const detail = item.exposure;
        const brand = index.brandOf(item);
        const models = [...index.ancestors(item.key)].filter(
          (key) => index.byKey.get(key)?.type === "model",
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
                  <BrandMark brand={brand} size={22} />
                ) : (
                  <Glyph name="external" size={18} />
                )}
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {brand ? `${brandLabel(brand)} ` : ""}
                  {detail?.type}
                </small>
              </span>
            </span>
            <p>{item.description}</p>
            <span className="db-card-foot">
              {detail?.maturity ? (
                <b className="ax-chip-tag">{detail.maturity} maturity</b>
              ) : (
                <span />
              )}
              <small>Built on {plural(models, "model")}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Metrics() {
  const { index, go } = useDocs();
  return (
    <div className="db-cards db-cards-small">
      {index.ofType("metric").map((item) => {
        const metric = item.metric;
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
            {metric?.definition[0] ? (
              <code>
                {metric.definition[0][0]}: {metric.definition[0][1]}
              </code>
            ) : null}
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
  const { index, go } = useDocs();
  const { projectName, groups, macros, ofType } = index;
  const text = readmeOf(index.overview, projectName);
  const found = coverage(index);
  const shape = layersOf(
    ofType("model").map((item) => ({
      key: item.key,
      folder: topOf(item),
      deps: item.deps,
    })),
  );
  return (
    <div className="db-article db-home">
      <section className="db-hero">
        <div className="db-hero-top">
          <small>
            {projectName} · generated {stamp(index.generatedAt)}
          </small>
          <Button onClick={onShare}>
            <Glyph name="link" />
            Share
          </Button>
        </div>
        <img className="db-art" src={art.docs} alt="" width={76} height={76} />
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
                {TYPE_LABELS[type][
                  ofType(type).length === 1 ? 0 : 1
                ].toLowerCase()}
              </button>
            ))}
          {macros[0] ? (
            <button
              type="button"
              onClick={() => go(docsPath(`macro.${macros[0]?.name}`))}
            >
              <Glyph name="code" size={15} />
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
            <Markdown text={text.rest} />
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
                      {plural(
                        index.resources.filter(
                          (item) => item.group === group.name,
                        ).length,
                        "resource",
                      )}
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
