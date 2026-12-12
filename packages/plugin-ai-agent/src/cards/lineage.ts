import { brandIn, mark } from "./brands";
import { C, h, INNER, img, svgUri, text } from "./draw";
import type { LineageCard } from "./schema";

const NODE_HEIGHT = 74;

export function layers(card: Pick<LineageCard, "nodes" | "edges">) {
  const depth = new Map(card.nodes.map((node) => [node.id, 0]));
  // Longest path, bounded by the node count so a cycle cannot loop forever.
  for (let round = 0; round < card.nodes.length; round++) {
    let moved = false;
    for (const [from, to] of card.edges) {
      const next = (depth.get(from) ?? 0) + 1;
      if (next > (depth.get(to) ?? 0) && next < card.nodes.length) {
        depth.set(to, next);
        moved = true;
      }
    }
    if (!moved) break;
  }
  const columns: LineageCard["nodes"][] = [];
  for (const node of card.nodes) {
    const index = depth.get(node.id) ?? 0;
    columns[index] = [...(columns[index] ?? []), node];
  }
  return columns.filter(Boolean);
}

const tone = {
  broken: { line: C.bad, fill: C.badBg, note: C.bad },
  changed: { line: C.warn, fill: C.warnBg, note: C.warn },
  affected: { line: C.warn, fill: C.raised, note: C.warn },
};

type Box = {
  node: LineageCard["nodes"][number];
  at: { x: number; y: number };
  width: number;
  icons: ReadonlyMap<string, string>;
};

/** One step of the lineage: its logo, name and state. */
function box({ node, at, width, icons }: Box) {
  const look = node.state
    ? tone[node.state]
    : { line: C.strong, fill: C.surface, note: C.faint };
  const brand = node.tool ? brandIn(node.tool).brand : undefined;
  const icon = node.serviceId ? icons.get(node.serviceId) : undefined;
  return h(
    {
      position: "absolute",
      left: at.x,
      top: at.y,
      width,
      height: NODE_HEIGHT,
      alignItems: "center",
      gap: 12,
      padding: "0 14px",
      borderRadius: 12,
      border: `${node.state ? 2 : 1}px solid ${look.line}`,
      background: look.fill,
    },
    brand ? mark(brand, 28) : icon && img(icon, 26),
    h(
      { flexDirection: "column", gap: 3, overflow: "hidden" },
      text(
        {
          fontFamily: "Mono",
          fontSize: width < 200 ? 14 : 16,
          color: C.primary,
          whiteSpace: "nowrap",
        },
        node.label,
      ),
      node.note &&
        text(
          { fontSize: 13, color: look.note, whiteSpace: "nowrap" },
          node.note,
        ),
    ),
  );
}

export function lineage(card: LineageCard, icons: ReadonlyMap<string, string>) {
  const columns = layers(card);
  const colWidth = INNER / columns.length;
  const nodeWidth = Math.min(260, colWidth - 56);
  const rowHeight = 96;
  const height =
    Math.max(...columns.map((column) => column.length)) * rowHeight;
  const position = new Map<string, { x: number; y: number }>();
  for (const [index, column] of columns.entries()) {
    const gap = height / column.length;
    for (const [row, node] of column.entries())
      position.set(node.id, {
        x: index * colWidth + (colWidth - nodeWidth) / 2,
        y: row * gap + (gap - NODE_HEIGHT) / 2,
      });
  }
  const state = new Map(card.nodes.map((node) => [node.id, node.state]));
  const lines = card.edges
    .map(([from, to]) => {
      const start = position.get(from);
      const end = position.get(to);
      if (!(start && end)) return "";
      const hot = state.get(from) !== undefined && state.get(to) !== undefined;
      const color = hot ? C.warn : C.strong;
      const x1 = start.x + nodeWidth;
      const y1 = start.y + NODE_HEIGHT / 2;
      const x2 = end.x;
      const y2 = end.y + NODE_HEIGHT / 2;
      const mid = (x1 + x2) / 2;
      return `<path d="M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2 - 8},${y2}" fill="none" stroke="${color}" stroke-width="2.5"/><path d="M${x2 - 10},${y2 - 6} L${x2},${y2} L${x2 - 10},${y2 + 6}" fill="none" stroke="${color}" stroke-width="2.5"/>`;
    })
    .join("");
  return h(
    { position: "relative", width: INNER, height },
    img(
      svgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${INNER}" height="${height}">${lines}</svg>`,
      ),
      INNER,
      height,
      { position: "absolute", left: 0, top: 0 },
    ),
    card.nodes.map((node) => {
      const at = position.get(node.id);
      return at && box({ node, at, width: nodeWidth, icons });
    }),
  );
}
