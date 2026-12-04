/*
 * A dependency graph that opens by group: groups first, nodes when asked for.
 * What a node says and what its panel offers belong to the tool.
 */
import { Button } from "@northgraindata/dsui-ui";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Glyph } from "../glyphs";
import { useRemembered } from "../list";
import { IconButton } from "../ui";
import { type Box, CARD, layout, NODE, type Node } from "./layout";
import "./graph.css";

export interface GraphFilter {
  id: string;
  label: string;
  tone: string;
  /** The count's word on a collapsed group, such as "failed". */
  short: (count: number) => string;
  test: (key: string) => boolean;
}

export interface PanelActions {
  /** Picks another node, opening its group. */
  pick: (key: string) => void;
  /** Replaces the selection text. */
  query: (query: string) => void;
  close: () => void;
}

export interface GraphProps {
  nodes: readonly (Node & { name: string })[];
  /** What the nodes are, such as "assets". */
  noun: string;
  select: (query: string) => Set<string> | undefined;
  reach: (keys: readonly string[], direction: "up" | "down") => Set<string>;
  placeholder: string;
  /** Said when a query matches nothing. */
  help: string;
  filters: readonly GraphFilter[];
  card: (key: string) => { tone: string; label: string; content: ReactNode };
  groupIcon: (keys: readonly string[]) => ReactNode;
  panel: (key: string, actions: PanelActions) => ReactNode;
  onOpen: (key: string) => void;
  /** Toolbar buttons for what is shown, given whether a query narrowed it. */
  actions?: (shown: string[], narrowed: boolean) => ReactNode;
  /** Buttons for several picked nodes. */
  pickedActions?: (picked: string[]) => ReactNode;
  openAll?: boolean;
  /** Where the view's choices are remembered. */
  stateKey: string;
  initialQuery?: string;
  focusKey?: string;
}

interface View {
  x: number;
  y: number;
  zoom: number;
}

const clamp = (zoom: number) => Math.min(1.6, Math.max(0.2, zoom));
/** Below this, a card's text cannot be read. */
const READABLE = 0.66;

const curve = (from: Box, to: Box) => {
  const x1 = from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = to.x;
  const y2 = to.y + to.height / 2;
  const bend = Math.max(40, (x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
};

export function Graph(props: GraphProps) {
  const { nodes, noun, filters, openAll = false, stateKey, focusKey } = props;
  const [query, setQuery] = useRemembered(
    `graph:${stateKey}:query`,
    props.initialQuery ?? "",
  );
  const [opened, setOpened] = useRemembered<readonly string[]>(
    `graph:${stateKey}:open`,
    [],
  );
  const [filter, setFilter] = useState("");
  const [chosen, setPicked] = useState<readonly string[]>(
    focusKey ? [focusKey] : [],
  );
  const [hovered, setHovered] = useState<string>();
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [moved, setMoved] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; view: View }>(undefined);

  const selection = props.select(query);
  const shown = selection
    ? nodes.filter((node) => selection.has(node.key))
    : nodes;
  const visible = new Set(shown.map((node) => node.key));
  // A node the query hides is no longer picked.
  const picked = chosen.filter((key) => visible.has(key));
  const everyGroup = [...new Set(shown.map((node) => node.group))];
  // A selection is small and meant to be read, so its groups start open.
  const open = new Set(openAll || selection ? everyGroup : opened);
  const signature = `${[...visible].join()}|${[...open].join()}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the signature stands for both inputs
  const made = useMemo(() => layout(shown, open), [signature]);

  const fit = (
    box: Box = { x: 0, y: 0, width: made.width, height: made.height },
    least = 0.2,
  ) => {
    const frame = canvas.current;
    if (!frame || !box.width) return;
    const zoom = clamp(
      Math.max(
        least,
        Math.min(
          1,
          (frame.clientWidth - 32) / box.width,
          (frame.clientHeight - 32) / box.height,
        ),
      ),
    );
    // What does not fit starts at its beginning, where the sources are.
    const start = (size: number, length: number, from: number) =>
      length * zoom > size - 32
        ? 16 - from * zoom
        : (size - length * zoom) / 2 - from * zoom;
    setView({
      zoom,
      x: start(frame.clientWidth, box.width, box.x),
      y: start(frame.clientHeight, box.height, box.y),
    });
  };

  const target = useRef<string>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: refits when the graph changes
  useEffect(() => {
    const wanted = target.current;
    target.current = undefined;
    const group = made.groups.find((item) => item.name === wanted);
    const node = made.nodes.find(
      (item) => item.key === (wanted ?? (moved ? undefined : focusKey)),
    );
    if (group) fit(group, 0.75);
    else if (node)
      fit(
        {
          x: node.x - 220,
          y: node.y - 120,
          width: node.width + 440,
          height: node.height + 240,
        },
        0.8,
      );
    else fit(undefined, READABLE);
  }, [signature]);

  useEffect(() => {
    const frame = canvas.current;
    if (!frame) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      setMoved(true);
      setView((now) => {
        if (!(event.ctrlKey || event.metaKey))
          return { ...now, x: now.x - event.deltaX, y: now.y - event.deltaY };
        const box = frame.getBoundingClientRect();
        const at = { x: event.clientX - box.left, y: event.clientY - box.top };
        const zoom = clamp(now.zoom * Math.exp(-event.deltaY / 200));
        return {
          zoom,
          x: at.x - ((at.x - now.x) / now.zoom) * zoom,
          y: at.y - ((at.y - now.y) / now.zoom) * zoom,
        };
      });
    };
    frame.addEventListener("wheel", wheel, { passive: false });
    return () => frame.removeEventListener("wheel", wheel);
  }, []);

  const zoomBy = (factor: number) => {
    const frame = canvas.current;
    if (!frame) return;
    setView((now) => {
      const at = { x: frame.clientWidth / 2, y: frame.clientHeight / 2 };
      const zoom = clamp(now.zoom * factor);
      return {
        zoom,
        x: at.x - ((at.x - now.x) / now.zoom) * zoom,
        y: at.y - ((at.y - now.y) / now.zoom) * zoom,
      };
    });
  };

  const press = (event: ReactPointerEvent) => {
    if ((event.target as Element).closest("button")) return;
    drag.current = { x: event.clientX, y: event.clientY, view };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const dragTo = (event: ReactPointerEvent) => {
    const from = drag.current;
    if (!from) return;
    setMoved(true);
    setView({
      ...from.view,
      x: from.view.x + event.clientX - from.x,
      y: from.view.y + event.clientY - from.y,
    });
  };

  // What the pointer or the picked node is connected to stays lit. A hidden
  // card never hears the pointer leave, so check it is still shown.
  const pointed = hovered && visible.has(hovered) ? hovered : undefined;
  const traced = pointed ?? (picked.length === 1 ? picked[0] : undefined);
  const lit = traced
    ? new Set([
        traced,
        ...props.reach([traced], "up"),
        ...props.reach([traced], "down"),
      ])
    : undefined;
  const matching = filters.find((item) => item.id === filter)?.test;
  const dim = (key: string) => {
    if (matching) return !matching(key);
    return lit ? !lit.has(key) : false;
  };
  const dimEnd = (id: string) => {
    const group = made.groups.find((item) => item.name === id);
    return group ? group.keys.every(dim) : dim(id);
  };

  const toggle = (name: string) => {
    target.current = open.has(name) ? undefined : name;
    setOpened(
      open.has(name)
        ? opened.filter((item) => item !== name)
        : [...opened, name],
    );
  };

  const single = picked.length === 1 ? picked[0] : undefined;
  const collapsible = !(openAll || selection);

  return (
    <div className="gx">
      <div className="gx-bar">
        <label className="ax-search gx-query">
          <Glyph name="search" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={props.placeholder}
            aria-label="Selection"
            spellCheck={false}
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear selection query"
              onClick={() => setQuery("")}
            >
              <Glyph name="close" size={13} />
            </button>
          ) : null}
        </label>
        <span className="gx-count">
          {shown.length === nodes.length
            ? `${nodes.length} ${noun}`
            : `${shown.length} of ${nodes.length} ${noun}`}
        </span>
        <span className="ax-grow" />
        {collapsible ? (
          <Button
            variant="secondary"
            size="small"
            onClick={() =>
              setOpened(open.size === everyGroup.length ? [] : everyGroup)
            }
          >
            <Glyph name="expand" size={13} />
            {open.size === everyGroup.length
              ? "Collapse all groups"
              : "Expand all groups"}
          </Button>
        ) : null}
        {shown.length
          ? props.actions?.(
              shown.map((node) => node.key),
              Boolean(selection),
            )
          : null}
      </div>
      <div className="gx-filters">
        {filters.map((item) => {
          const found = shown.filter((node) => item.test(node.key));
          return found.length ? (
            <button
              type="button"
              key={item.id}
              aria-pressed={filter === item.id}
              onClick={() => {
                const next = filter === item.id ? "" : item.id;
                setFilter(next);
                // Open the groups that hold a match, so it can be seen.
                if (next && collapsible)
                  setOpened([
                    ...new Set([...opened, ...found.map((node) => node.group)]),
                  ]);
              }}
            >
              <i className="ax-dot" data-state={item.tone} aria-hidden="true" />
              {item.label}
              <b>{found.length}</b>
            </button>
          ) : null;
        })}
      </div>
      <div className="gx-body" data-panel={Boolean(single)}>
        <div
          className="gx-canvas"
          ref={canvas}
          onPointerDown={press}
          onPointerMove={dragTo}
          onPointerUp={() => {
            drag.current = undefined;
          }}
          data-dsui-scroll
          style={
            {
              "--zoom": view.zoom,
              "--x": `${view.x}px`,
              "--y": `${view.y}px`,
            } as CSSProperties
          }
        >
          <div
            className="gx-world"
            style={{
              width: made.width,
              height: made.height,
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
            }}
          >
            {made.groups
              .filter((group) => group.open)
              .map((group) => (
                <div
                  key={group.name}
                  className="gx-group"
                  style={{
                    left: group.x,
                    top: group.y,
                    width: group.width,
                    height: group.height,
                  }}
                >
                  {collapsible ? (
                    <button
                      type="button"
                      className="gx-group-name"
                      aria-expanded="true"
                      title={`Collapse ${group.name}`}
                      onClick={() => toggle(group.name)}
                    >
                      <Glyph name="down" size={13} />
                      {group.name}
                      <small>{group.keys.length}</small>
                    </button>
                  ) : (
                    <span className="gx-group-name">{group.name}</span>
                  )}
                </div>
              ))}
            <svg width={made.width} height={made.height} aria-hidden="true">
              {made.edges.map((edge) => (
                <path
                  key={`${edge.from}>${edge.to}`}
                  d={curve(edge.fromBox, edge.toBox)}
                  data-dim={dimEnd(edge.from) || dimEnd(edge.to)}
                  data-lit={
                    Boolean(lit) &&
                    !matching &&
                    !(dimEnd(edge.from) || dimEnd(edge.to))
                  }
                />
              ))}
            </svg>
            {made.groups
              .filter((group) => !group.open)
              .map((group) => {
                const counts = filters
                  .map(
                    (item) =>
                      [item, group.keys.filter(item.test).length] as const,
                  )
                  .filter(([, count]) => count);
                return (
                  <button
                    type="button"
                    key={group.name}
                    className="gx-card"
                    aria-expanded="false"
                    aria-label={`${group.name}, ${group.keys.length} ${noun}, collapsed`}
                    data-dim={group.keys.every(dim)}
                    style={{ left: group.x, top: group.y, ...CARD }}
                    onClick={() => toggle(group.name)}
                  >
                    <span className="gx-node-name">
                      {props.groupIcon(group.keys)}
                      <strong title={group.name}>{group.name}</strong>
                      <Glyph name="right" size={14} />
                    </span>
                    <small>
                      {group.keys.length} {noun}
                    </small>
                    <span className="gx-group-states">
                      {counts.length ? (
                        counts.map(([item, count]) => (
                          <span
                            key={item.id}
                            title={`${count}: ${item.label.toLowerCase()}`}
                          >
                            <i className="ax-dot" data-state={item.tone} />
                            {count} {item.short(count)}
                          </span>
                        ))
                      ) : (
                        <span>
                          <i className="ax-dot" data-state="success" />
                          All fine
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            {made.nodes.map((node) => {
              const card = props.card(node.key);
              return (
                <button
                  type="button"
                  key={node.key}
                  className="gx-node"
                  data-state={card.tone}
                  data-dim={dim(node.key)}
                  aria-pressed={picked.includes(node.key)}
                  aria-label={card.label}
                  style={{ left: node.x, top: node.y, ...NODE }}
                  onMouseEnter={() => setHovered(node.key)}
                  onMouseLeave={() => setHovered(undefined)}
                  onClick={(event) =>
                    setPicked(
                      event.shiftKey || event.metaKey || event.ctrlKey
                        ? picked.includes(node.key)
                          ? picked.filter((key) => key !== node.key)
                          : [...picked, node.key]
                        : [node.key],
                    )
                  }
                  onDoubleClick={() => props.onOpen(node.key)}
                >
                  {card.content}
                </button>
              );
            })}
          </div>
          {shown.length ? null : (
            <div className="gx-empty">
              <strong>Nothing matches “{query}”</strong>
              <p>{props.help}</p>
              <Button variant="secondary" onClick={() => setQuery("")}>
                Show all {noun}
              </Button>
            </div>
          )}
          <div className="gx-zoom">
            <IconButton
              icon="plus"
              label="Zoom in"
              onClick={() => zoomBy(1.25)}
            />
            <span>{Math.round(view.zoom * 100)}%</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Zoom out"
              onClick={() => zoomBy(0.8)}
            >
              −
            </Button>
            <IconButton
              icon="expand"
              label="Fit the whole graph"
              onClick={() => fit()}
            />
          </div>
          {picked.length > 1 ? (
            <div className="gx-picked" role="status">
              <strong>
                {picked.length} {noun} selected
              </strong>
              {props.pickedActions?.([...picked])}
              <Button
                size="small"
                variant="ghost"
                onClick={() => setPicked([])}
              >
                Clear
              </Button>
            </div>
          ) : null}
        </div>
        {single
          ? props.panel(single, {
              pick: (key) => {
                const group = nodes.find((node) => node.key === key)?.group;
                if (group && !open.has(group)) setOpened([...opened, group]);
                setPicked([key]);
              },
              query: (next) => {
                setQuery(next);
                setFilter("");
              },
              close: () => setPicked([]),
            })
          : null}
      </div>
    </div>
  );
}

/** The nodes next to the picked one, for a panel. */
export function Neighbours({
  title,
  items,
  onPick,
}: {
  title: string;
  items: readonly { key: string; name: string; tone: string; state: string }[];
  onPick: (key: string) => void;
}) {
  return (
    <section>
      <h3>
        {title} <small>{items.length}</small>
      </h3>
      {items.slice(0, 8).map((item) => (
        <button type="button" key={item.key} onClick={() => onPick(item.key)}>
          <i
            className="ax-dot"
            data-state={item.tone}
            role="img"
            aria-label={item.state}
          />
          <span title={item.key}>{item.name}</span>
        </button>
      ))}
      {items.length > 8 ? <small>and {items.length - 8} more</small> : null}
      {items.length ? null : <small>None</small>}
    </section>
  );
}

/** Narrows the graph to what is around one node. */
export function FocusButtons({
  name,
  onQuery,
}: {
  name: string;
  onQuery: (query: string) => void;
}) {
  return (
    <div className="gx-focus">
      <span>Show only</span>
      {(
        [
          ["Upstream", `+${name}`],
          ["Downstream", `${name}+`],
          ["Both", `+${name}+`],
        ] as const
      ).map(([label, query]) => (
        <button type="button" key={label} onClick={() => onQuery(query)}>
          {label}
        </button>
      ))}
    </div>
  );
}
