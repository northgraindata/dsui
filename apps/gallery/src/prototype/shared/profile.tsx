/*
 * A query as a graph of operators. Rows flow upwards into the result. A plan
 * shows what each operator will do; a run shows where the time went.
 */
import { type ReactNode, useState } from "react";
import { count, millis } from "./format";
import { Bar } from "./records";
import "./profile.css";

export interface Operator {
  id: string;
  name: string;
  detail: string;
  inputs: Operator[];
  /** Rows it hands on. */
  rows?: number;
  /** Summed over the threads that ran it. */
  ms?: number;
  /** A plan's line under the name, such as how much a read can skip. */
  hint?: string;
  /** What looks wrong with this operator. */
  warning?: string;
  /** What the run measured about it. */
  facts?: [label: string, value: string][];
}

export interface Profile {
  root: Operator;
  /** What the whole run measured. Absent from a plan. */
  statistics?: [label: string, value: string][];
  /**
   * Where the run's time went, as shares that add up to the whole. Only for a
   * tool that measures it that way.
   */
  breakdown?: [label: string, share: number][];
}

export const flatten = (node: Operator): Operator[] => [
  node,
  ...node.inputs.flatMap(flatten),
];

const percent = (share: number) =>
  share > 0 && share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(1)}%`;

interface TreeProps {
  node: Operator;
  total: number;
  selected: string;
  onSelect: (id: string) => void;
}

function Tree({ node, total, selected, onSelect }: TreeProps) {
  const share = total ? (node.ms ?? 0) / total : 0;
  return (
    <div className="pf-branch">
      <button
        type="button"
        className="pf-operator"
        aria-pressed={selected === node.id}
        data-warning={Boolean(node.warning)}
        onClick={() => onSelect(node.id)}
      >
        <span>
          <strong>{node.name}</strong>
          {total ? <b>{percent(share)}</b> : null}
        </span>
        <code title={node.detail}>{node.detail}</code>
        {total ? (
          <Bar share={share} label={`${percent(share)} of operator time`} />
        ) : null}
        {!total && node.hint ? <small>{node.hint}</small> : null}
        {node.warning ? <em>{node.warning}</em> : null}
      </button>
      {node.inputs.length ? (
        <div className="pf-inputs" data-forked={node.inputs.length > 1}>
          {node.inputs.map((input) => (
            <div className="pf-input" key={input.id}>
              <span
                className="pf-edge"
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

/** One bar cut into where the time went, with the shares written out. */
function Breakdown({ parts }: { parts: [string, number][] }) {
  return (
    <section>
      <h3>Where the time went</h3>
      <div
        className="pf-breakdown"
        role="img"
        aria-label={parts
          .map(([label, share]) => `${label} ${percent(share)}`)
          .join(", ")}
      >
        {parts.map(([label, share], at) => (
          <i key={label} data-part={at} style={{ width: `${share * 100}%` }} />
        ))}
      </div>
      <dl>
        {parts.map(([label, share], at) => (
          <div key={label}>
            <dt>
              <span className="pf-key" data-part={at} aria-hidden="true" />
              {label}
            </dt>
            <dd>{percent(share)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const factsOf = (node: Operator, time: string): [string, string][] => [
  [time, millis(node.ms ?? 0)],
  ["Rows out", (node.rows ?? 0).toLocaleString("en")],
  ...(node.facts ?? []),
];

export function ProfileView({
  profile,
  extra,
  timeLabel = "Time on all threads",
}: {
  /** What the tool's time of one operator is. */
  timeLabel?: string;
  profile: Profile;
  /** What a tool knows about the selected operator beyond its figures. */
  extra?: (node: Operator) => ReactNode;
}) {
  const nodes = flatten(profile.root);
  const ran = Boolean(profile.statistics);
  const total = ran ? nodes.reduce((sum, node) => sum + (node.ms ?? 0), 0) : 0;
  const costly = [...nodes]
    .sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0))
    .slice(0, 3);
  const [picked, setPicked] = useState("");
  const selected =
    nodes.find((node) => node.id === picked) ??
    (ran ? costly[0] : nodes.find((node) => !node.inputs.length)) ??
    profile.root;
  return (
    <div className="pf-profile">
      <div className="pf-graph" data-dsui-scroll>
        <Tree
          node={profile.root}
          total={total}
          selected={selected.id}
          onSelect={setPicked}
        />
      </div>
      <div className="pf-profile-side">
        {profile.breakdown ? <Breakdown parts={profile.breakdown} /> : null}
        {ran ? (
          <section>
            <h3>Most expensive</h3>
            {costly.map((node) => (
              <button
                type="button"
                className="pf-costliest"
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
            <Facts items={factsOf(selected, timeLabel)} />
          </section>
        ) : null}
        {extra?.(selected)}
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
