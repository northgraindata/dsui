/* The files behind everything else: what is there, how old, and what is not. */
import { Button, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Row, RowControls } from "../shared/row";
import { Source } from "../shared/source";
import { stamp } from "../shared/time";
import { go, IconButton, Panel, Tabs } from "../shared/ui";
import {
  type Artifact,
  artifacts,
  excerptOf,
  origin,
  summaryOf,
} from "./artifacts-data";
import { CiSetup } from "./ci-dialog";
import { mode } from "./mode";
import { copy, Header, runPath } from "./parts";

const states: Record<Artifact["state"], [label: string, tone: string]> = {
  current: ["Current", "success"],
  behind: ["Older than the manifest", "up_for_retry"],
  missing: ["Not found", "none"],
};

const download = (name: string) =>
  notify.success(`Downloading ${name} (prototype)`);

export function Artifacts() {
  const [help, setHelp] = useState(false);
  return (
    <>
      <Header
        art="artifacts"
        title="Artifacts"
        meta={
          <span>
            {mode === "cloud"
              ? "From dbt Cloud's latest production runs"
              : mode === "push"
                ? "The latest upload of each file"
                : "From /srv/dbt/acme_analytics/target"}
          </span>
        }
        actions={
          mode === "push" ? (
            <Button variant="secondary" onClick={() => setHelp(true)}>
              <Glyph name="upload" />
              CI setup
            </Button>
          ) : null
        }
      />
      <Panel flush>
        <div className="ax-table db-artifact-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>File</span>
            <span>Generated</span>
            <span>Status</span>
            <span>Size</span>
            <span />
          </div>
          {artifacts.map((item) => {
            const [label, tone] = states[item.state];
            const missing = item.state === "missing";
            const cells = (
              <>
                <i
                  className="ax-dot"
                  data-state={tone}
                  role="img"
                  aria-label={label}
                />
                <span className="db-two">
                  <strong>{item.name}</strong>
                  <small>
                    {missing ? "Without it: no " : ""}
                    {missing
                      ? item.gives.charAt(0).toLowerCase() + item.gives.slice(1)
                      : item.gives}
                  </small>
                </span>
                <span className="db-two">
                  <span>
                    {item.generated && !missing ? stamp(item.generated) : "—"}
                  </span>
                  <small title={origin(item)}>{origin(item)}</small>
                </span>
                <span className="db-two">
                  <span>{label}</span>
                  <small>
                    {item.command && item.state !== "current"
                      ? `Written by ${item.command}`
                      : item.version
                        ? `Schema ${item.version}`
                        : ""}
                  </small>
                </span>
                <span>{missing ? "—" : item.size}</span>
              </>
            );
            return missing ? (
              <div
                className="ax-tr ax-tr-static db-artifact-missing"
                key={item.name}
              >
                {cells}
                <span />
              </div>
            ) : (
              <Row
                key={item.name}
                to={`/artifacts/${item.name}`}
                label={`${item.name}, ${label}`}
              >
                {cells}
                <RowControls>
                  <IconButton
                    icon="download"
                    label={`Download ${item.name}`}
                    onClick={() => download(item.name)}
                  />
                </RowControls>
              </Row>
            );
          })}
        </div>
      </Panel>
      {help ? <CiSetup onClose={() => setHelp(false)} /> : null}
    </>
  );
}

export function ArtifactPage({ item }: { item: Artifact }) {
  const [tab, setTab] = useState("Summary");
  const [label, tone] = states[item.state];
  const excerpt = excerptOf(item);
  return (
    <>
      <Header
        art="artifacts"
        title={item.name}
        crumbs={[["Artifacts", "/artifacts"]]}
        subtitle={item.gives}
        meta={
          <>
            <span className="ax-pill" data-state={tone}>
              <i className="ax-dot" data-state={tone} aria-hidden="true" />
              {label}
            </span>
            {item.generated ? (
              <span>Generated {stamp(item.generated)}</span>
            ) : null}
            {item.version ? <span>Schema {item.version}</span> : null}
            <span>{item.size}</span>
            {item.run ? (
              <button
                type="button"
                className="ax-link"
                onClick={() => go(runPath(item.run?.id ?? ""))}
              >
                Run {item.run.id}
              </button>
            ) : (
              <span>{origin(item)}</span>
            )}
          </>
        }
        actions={
          <Button onClick={() => download(item.name)}>
            <Glyph name="download" />
            Download
          </Button>
        }
      />
      {item.state === "behind" ? (
        <p className="db-note">
          <Glyph name="alert" size={14} />
          It was generated before the current manifest, so newer columns may
          have no type here. Run {item.command}.
        </p>
      ) : null}
      <Tabs tabs={["Summary", "JSON"]} value={tab} onChange={setTab} />
      {tab === "Summary" ? (
        <div className="db-counts">
          {summaryOf(item).map(([name, value]) => (
            <article key={name}>
              <small>{name}</small>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
      ) : (
        <>
          <p className="db-compare">
            The start of the file. Download it to read all of it.
          </p>
          <Source name={item.name} text={excerpt} />
        </>
      )}
      {item.name === "manifest.json" ? (
        <Panel
          title="Build only what a branch changes"
          aside={
            <Button
              size="small"
              variant="secondary"
              onClick={() =>
                copy(
                  "dbt build --select state:modified+ --defer --state ./prod-artifacts",
                  "Command",
                )
              }
            >
              <Glyph name="copy" size={13} />
              Copy
            </Button>
          }
        >
          <p className="ax-muted">
            Put this file in ./prod-artifacts, and dbt compares your branch with
            production.
          </p>
          <code className="db-command">
            dbt build --select state:modified+ --defer --state ./prod-artifacts
          </code>
        </Panel>
      ) : null}
    </>
  );
}
