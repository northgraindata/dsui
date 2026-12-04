/* One task in its graph: what ran before it and what waits for it. */
import { Button } from "@northgraindata/dsui-ui";
import { Glyph } from "../shared/glyphs";
import { Graph, type PanelActions } from "../shared/graph/canvas";
import { CodePanel } from "../shared/record-parts";
import { Dot, Pill, Tiles } from "../shared/records";
import { stamp, stampSeconds } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { Header, taskPath, warehousePath } from "./parts";
import { graphOf, type Task, taskByKey, taskSelector } from "./pipeline-data";
import { rootOf, stateOf, TaskActions } from "./task-actions";
import { runStrip } from "./transformation";

const filters = [
  {
    id: "failed",
    label: "Failed",
    tone: "failed",
    short: () => "failed",
    test: (key: string) => taskByKey.get(key)?.result === "FAILED",
  },
  {
    id: "skipped",
    label: "Skipped",
    tone: "skipped",
    short: () => "skipped",
    test: (key: string) => taskByKey.get(key)?.result === "SKIPPED",
  },
];

function Node({ item }: { item: Task }) {
  const [tone, label] = stateOf(item);
  return (
    <>
      <span className="gx-node-name">
        <Glyph name="bolt" size={13} />
        <strong title={item.name}>{item.name}</strong>
      </span>
      <span className="gx-node-state">
        <Dot tone={tone} label={label} />
        {label}
      </span>
    </>
  );
}

function NodePanel({ item, actions }: { item: Task; actions: PanelActions }) {
  const [tone, label] = stateOf(item);
  return (
    <aside className="gx-node-panel" aria-label={`Task ${item.name}`}>
      <header>
        <div>
          <strong title={item.key}>{item.name}</strong>
          <small>{item.schema}</small>
        </div>
        <IconButton icon="close" label="Close panel" onClick={actions.close} />
      </header>
      <Pill tone={tone} label={label} />
      {item.error ? (
        <div className="gx-error-line">
          <code>{item.error}</code>
        </div>
      ) : null}
      <div className="gx-panel-actions">
        <Button
          type="button"
          size="small"
          onClick={() => go(taskPath(item.key))}
        >
          Open task
        </Button>
      </div>
      <dl>
        <dt>Last run</dt>
        <dd>{stamp(item.last)}</dd>
        <dt>Warehouse</dt>
        <dd>{item.warehouse}</dd>
      </dl>
    </aside>
  );
}

export function TaskPage({ item }: { item: Task }) {
  const [tone, label] = stateOf(item);
  const members = graphOf(item.graph);
  const root = rootOf(item.graph);
  return (
    <>
      <Header
        art="lineage"
        title={item.name}
        crumbs={[["Transformation", "/transformation"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>{item.schema}</span>
            <button
              type="button"
              className="ax-link"
              onClick={() => go(warehousePath(item.warehouse))}
            >
              {item.warehouse}
            </button>
          </>
        }
        actions={<TaskActions item={item} />}
      />
      {item.error ? (
        <pre className="rx-error" role="alert">
          {item.error}
        </pre>
      ) : null}
      {root.suspendedByFailures && root.key !== item.key ? (
        <p className="sf-note">
          <Glyph name="alert" size={14} />
          The graph does not run on its schedule: {root.name} is suspended after
          failures.
        </p>
      ) : null}
      <Tiles
        items={[
          { label: "Last run", value: stampSeconds(item.last) },
          {
            label: item.deps.length ? "Runs after" : "Schedule",
            value: item.deps.length
              ? item.deps.map((key) => key.split(".").pop()).join(", ")
              : (item.schedule?.replace("USING CRON ", "") ?? ""),
          },
        ]}
      />
      <Panel title="Recent runs">{runStrip(item.history)}</Panel>
      {members.length > 1 ? (
        <Panel title="Task graph" flush>
          <div className="sf-graph">
            <Graph
              nodes={members.map((member) => ({
                key: member.key,
                name: member.name,
                group: member.graph,
                deps: member.deps,
              }))}
              noun="tasks"
              select={taskSelector.select}
              reach={taskSelector.reach}
              placeholder="Task name, +name or name+"
              help="Try part of a task's name."
              filters={filters}
              card={(key) => {
                const found = taskByKey.get(key) as Task;
                return {
                  tone: stateOf(found)[0],
                  label: `${found.name}, ${stateOf(found)[1]}`,
                  content: <Node item={found} />,
                };
              }}
              groupIcon={() => <Glyph name="bolt" size={13} />}
              panel={(key, actions) => (
                <NodePanel
                  item={taskByKey.get(key) as Task}
                  actions={actions}
                />
              )}
              onOpen={(key) => go(taskPath(key))}
              openAll
              stateKey={`snowflake:${item.graph}`}
            />
          </div>
        </Panel>
      ) : null}
      <CodePanel title="Definition" what="Definition" text={item.definition} />
    </>
  );
}
