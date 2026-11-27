/*
 * A query as a graph of operators. Rows flow upwards into the result. Before a
 * run it shows what indexes skip; after one, where the time went.
 */
import { useState } from "react";
import { count, millis } from "./format";
import { Bar } from "./parts";
import { flatten, type Operator, type Profile } from "./profile-data";

const percent = (share: number) =>
  share > 0 && share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(1)}%`;

const skipped = (node: Operator) => {
  const left = node.index?.steps.at(-1)?.left;
  return node.index && left !== undefined
    ? { left, of: node.index.granules }
    : undefined;
};

interface TreeProps {
  node: Operator;
  total: number;
  selected: string;
  onSelect: (id: string) => void;
}

function Tree({ node, total, selected, onSelect }: TreeProps) {
  const share = total ? (node.ms ?? 0) / total : 0;
  const read = skipped(node);
  return (
    <div className="ck-branch">
      <button
        type="button"
        className="ck-operator"
        aria-pressed={selected === node.id}
        onClick={() => onSelect(node.id)}
      >
        <span>
          <strong>{node.name}</strong>
          {total ? <b>{percent(share)}</b> : null}
        </span>
        <code title={node.detail}>{node.detail}</code>
        {total ? (
          <Bar share={share} label={`${percent(share)} of operator time`} />
        ) : read ? (
          <small>
            {read.left.toLocaleString("en")} of {read.of.toLocaleString("en")}{" "}
            granules
          </small>
        ) : null}
      </button>
      {node.inputs.length ? (
        <div className="ck-inputs" data-forked={node.inputs.length > 1}>
          {node.inputs.map((input) => (
            <div className="ck-input" key={input.id}>
              <span
                className="ck-edge"
                data-heavy={(input.rows ?? 0) > 1_000_000}
              >
                {input.rows === undefined ? null : (
                  <small>{count(input.rows)} rows</small>
                )}
              </span>
              <Tree
                node={input}
                total={total}
                selected={selected}
                onSelect={onSelect}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function IndexSteps({ node }: { node: Operator }) {
  if (!node.index) return null;
  const { granules, steps } = node.index;
  return (
    <section>
      <h3>Granules left after each index</h3>
      {steps.map((step) => (
        <div className="ck-step" key={step.index}>
          <span>
            <strong>{step.index}</strong>
            <small>{step.left.toLocaleString("en")}</small>
          </span>
          <Bar
            share={step.left / granules}
            tone={step.left / granules > 0.4 ? "warn" : "good"}
            label={`${step.left} of ${granules} granules left`}
          />
          <code title={step.condition}>{step.condition}</code>
        </div>
      ))}
    </section>
  );
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProfileView({ profile }: { profile: Profile }) {
  const nodes = flatten(profile.root);
  const ran = Boolean(profile.statistics);
  const total = ran ? nodes.reduce((sum, node) => sum + (node.ms ?? 0), 0) : 0;
  const costly = [...nodes]
    .sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0))
    .slice(0, 3);
  const [picked, setPicked] = useState("");
  const selected =
    nodes.find((node) => node.id === picked) ??
    (ran ? costly[0] : nodes.find((node) => node.index)) ??
    profile.root;
  return (
    <div className="ck-profile">
      <div className="ck-graph" data-dsui-scroll>
        <Tree
          node={profile.root}
          total={total}
          selected={selected.id}
          onSelect={setPicked}
        />
      </div>
      <div className="ck-profile-side">
        {ran ? (
          <section>
            <h3>Most expensive</h3>
            {costly.map((node) => (
              <button
                type="button"
                className="ck-costliest"
                key={node.id}
                aria-pressed={selected.id === node.id}
                onClick={() => setPicked(node.id)}
              >
                <span>
                  {node.name} <small>{node.detail}</small>
                </span>
                <b>{percent((node.ms ?? 0) / total)}</b>
              </button>
            ))}
          </section>
        ) : null}
        {ran ? (
          <section>
            <h3>{selected.name}</h3>
            <Facts
              items={[
                ["Time on all threads", millis(selected.ms ?? 0)],
                ["Waiting for input", millis(selected.waited ?? 0)],
                ["Rows out", (selected.rows ?? 0).toLocaleString("en")],
              ]}
            />
          </section>
        ) : null}
        <IndexSteps node={selected} />
        {profile.statistics ? (
          <section>
            <h3>Whole query</h3>
            <Facts items={profile.statistics} />
          </section>
        ) : null}
      </div>
    </div>
  );
}
