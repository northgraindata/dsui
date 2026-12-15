import { getCollection } from "astro:content";
import { readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import sharp from "sharp";
import { fetchReleases } from "./changelog";
import { cloudPrice } from "./pricing";

/** What one share card shows. Everything comes from the pages themselves, so a new page gets a card on the next build. */
export type Card = {
  /** Small label above the title, such as the docs section. */
  kicker?: string;
  title: string;
  subtitle: string;
  visual:
    | { kind: "icon"; src: string }
    | { kind: "icons"; srcs: string[] }
    | { kind: "none" }
    | { kind: "screen" }
    | { kind: "prices" }
    | { kind: "version"; text: string };
  /** The picture behind the card. */
  background?: "aurora" | "hands";
};

export const WIDTH = 1200;
export const HEIGHT = 630;

const site = process.cwd();
const publicFile = (path: string) => join(site, "public", path);

/** The path of a page's card, such as `/og/product/dex.png`. Home is `/og/home.png`. */
export const cardPath = (pathname: string) =>
  `/og${pathname.replace(/\/$/, "") || "/home"}.png`;

/** Every page that has a card, keyed by its pathname with a trailing slash. */
export async function cards(): Promise<Map<string, Card>> {
  const plugins = await getCollection("plugins");
  const integrations = await getCollection("integrations");
  const icons = plugins
    .sort((a, b) => a.data.order - b.data.order)
    .map(({ data }) => data.icon);
  const logos = integrations
    .sort((a, b) => a.data.order - b.data.order)
    .map(({ data }) => data.logo);

  const version = (await fetchReleases())[0]?.version;

  const map = new Map<string, Card>([
    [
      "/docs/",
      {
        title: "DSUI documentation",
        subtitle: "Guides, SDKs and reference",
        kicker: "DOCS",
        visual: { kind: "none" },
      },
    ],
    [
      "/",
      {
        title: "Control plane for your data stack",
        subtitle: "Run every data tool from one workspace",
        visual: { kind: "screen" },
      },
    ],
    [
      "/pricing/",
      {
        title: "Pricing",
        subtitle: `Open source, or Cloud at ${cloudPrice.amount}/mo`,
        visual: { kind: "prices" },
      },
    ],
    [
      "/benchmarks/",
      {
        kicker: "BENCHMARKS",
        title: "DSUI on ADE-bench",
        subtitle: "Tasks solved and cost per task",
        visual: { kind: "none" },
      },
    ],
    [
      "/changelog/",
      {
        title: "Changelog",
        subtitle: "What changed in every release",
        visual: {
          kind: "version",
          text: version ? `v${version}` : "Changelog",
        },
      },
    ],
    [
      "/cloud/",
      {
        title: "DSUI Cloud",
        subtitle: "Every Cloud plugin, managed for you",
        visual: { kind: "icons", srcs: icons.slice(0, 9) },
      },
    ],
    [
      "/product/",
      {
        title: "Plugins",
        subtitle: "Everything around your data stack",
        visual: { kind: "icons", srcs: icons.slice(0, 9) },
      },
    ],
    [
      "/integrations/",
      {
        title: "Integrations",
        subtitle: "The data tools DSUI connects to",
        visual: { kind: "icons", srcs: logos.slice(0, 9) },
      },
    ],
    [
      "/deployments/",
      {
        title: "Deploy DSUI",
        subtitle: "Managed cloud or self-hosted",
        visual: { kind: "icons", srcs: icons.slice(0, 9) },
      },
    ],
  ]);
  for (const [pathname, card] of docsCards()) map.set(pathname, card);
  for (const { id, data } of plugins)
    map.set(`/product/${id}/`, {
      title: data.name,
      subtitle: data.tagline,
      visual: { kind: "icon", src: data.icon },
    });
  for (const { id, data } of integrations)
    map.set(`/integrations/${id}/`, {
      title: data.name,
      subtitle: data.tagline,
      visual: { kind: "icon", src: data.logo },
    });
  for (const key of ["/", "/cloud/"]) {
    const card = map.get(key);
    if (card) card.background = "hands";
  }
  return map;
}

/** One card for every page of the documentation, read from its frontmatter. */
function docsCards(): Map<string, Card> {
  const root = join(site, "../docs/content/docs");
  const found = new Map<string, Card>();
  let files: string[] = [];
  try {
    files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
      (file) => file.endsWith(".mdx"),
    );
  } catch {
    return found;
  }
  const field = (head: string, name: string) => {
    const match = new RegExp(`^${name}:\\s*(.+)$`, "m").exec(head);
    return match?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
  };
  for (const file of files) {
    const head =
      /^---\n([\s\S]*?)\n---/.exec(
        readFileSync(join(root, file), "utf8"),
      )?.[1] ?? "";
    const title = field(head, "title");
    if (!title) continue;
    const slug = file.replace(/\.mdx$/, "").replace(/(^|\/)index$/, "");
    if (!slug) continue;
    const section = slug.split("/")[0] ?? "docs";
    found.set(`/docs/${slug}/`, {
      kicker: `DOCS / ${section.replace(/-/g, " ").toUpperCase()}`,
      title,
      subtitle: field(head, "description"),
      visual: { kind: "none" },
    });
  }
  return found;
}

const fonts = async () =>
  Promise.all(
    (
      [
        [400, "latin-400"],
        [600, "latin-600"],
        [700, "latin-700"],
      ] as const
    ).map(async ([weight, file]) => ({
      name: "Inter",
      weight,
      style: "normal" as const,
      data: await readFile(
        join(
          site,
          `node_modules/@fontsource/inter/files/inter-${file}-normal.woff`,
        ),
      ),
    })),
  );

/** Satori reads PNG, JPEG and SVG, so anything else is turned into PNG first. */
async function image(src: string, size: number): Promise<string> {
  const file = await readFile(publicFile(src));
  if (src.endsWith(".svg")) {
    const png = await sharp(file, { density: 300 })
      .resize(size, size, { fit: "contain", background: "#00000000" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  }
  const png = await sharp(file)
    .resize(size, size, { fit: "contain", background: "#00000000" })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

async function screen(): Promise<string> {
  const png = await sharp(publicFile("/assets/product.png"))
    .resize({ width: 1000 })
    .png({ quality: 80 })
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

type Node = { type: string; props: Record<string, unknown> };
const h = (
  type: string,
  style: Record<string, unknown>,
  children?: unknown,
  extra: Record<string, unknown> = {},
): Node => ({
  type,
  props: { ...extra, style: { display: "flex", ...style }, children },
});

async function backdrop(name: "aurora" | "hands"): Promise<string> {
  const file =
    name === "hands"
      ? "/assets/footer-ascii-blue.webp"
      : "/assets/platform-aurora-grain.jpg";
  const shade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#020617" stop-opacity="0.94"/><stop offset="0.55" stop-color="#020617" stop-opacity="0.7"/><stop offset="1" stop-color="#020617" stop-opacity="0.35"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  );
  const jpg = await sharp(publicFile(file))
    .resize(WIDTH, HEIGHT, { fit: "cover" })
    .composite([{ input: shade }])
    .jpeg({ quality: 82 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
}

async function visual(card: Card): Promise<Node> {
  const v = card.visual;
  if (v.kind === "none") return h("div", {}, []);
  if (v.kind === "icon") {
    const src = await image(v.src, 200);
    return h(
      "div",
      {
        width: 300,
        height: 300,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 64,
        border: "2px solid #1e2a4a",
        background: "#0a1022",
      },
      h("img", { width: 200, height: 200 }, undefined, { src }),
    );
  }
  if (v.kind === "icons") {
    const sources = await Promise.all(v.srcs.map((src) => image(src, 72)));
    return h(
      "div",
      { width: 380, flexWrap: "wrap", gap: 18, justifyContent: "flex-end" },
      sources.map((src) =>
        h(
          "div",
          {
            width: 108,
            height: 108,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 26,
            border: "2px solid #1e2a4a",
            background: "#0a1022",
          },
          h("img", { width: 64, height: 64 }, undefined, { src }),
        ),
      ),
    );
  }
  if (v.kind === "prices") {
    const tile = (price: string, label: string, accent: boolean) =>
      h(
        "div",
        {
          flexDirection: "column",
          width: 158,
          padding: 26,
          borderRadius: 28,
          border: `2px solid ${accent ? "#3b82f6" : "#1e2a4a"}`,
          background: accent ? "#0c1a40" : "#0a1022",
        },
        [
          h(
            "div",
            {
              fontSize: 64,
              fontWeight: 700,
              letterSpacing: -3,
              color: accent ? "#93c5fd" : "#ffffff",
            },
            price,
          ),
          h("div", { fontSize: 24, color: "#94a3b8", marginTop: 6 }, label),
        ],
      );
    return h("div", { gap: 16 }, [
      tile("$0", "Community", false),
      tile(cloudPrice.amount, "Cloud per month", true),
    ]);
  }
  if (v.kind === "version") {
    return h("div", { flexDirection: "column", alignItems: "flex-end" }, [
      h("div", { fontSize: 24, color: "#94a3b8", letterSpacing: 4 }, "LATEST"),
      h(
        "div",
        {
          fontSize: 84,
          fontWeight: 700,
          letterSpacing: -3,
          color: "#93c5fd",
          marginTop: 8,
        },
        v.text,
      ),
    ]);
  }
  const src = await screen();
  return h(
    "div",
    {
      width: 620,
      height: 400,
      borderRadius: 24,
      overflow: "hidden",
      border: "2px solid #1e2a4a",
      marginRight: -70,
      marginBottom: -50,
    },
    h("img", { width: 940, height: 494 }, undefined, { src }),
  );
}

/** One share card as a PNG, in the size social networks show. */
/** Shortens to a whole word so the card never ends mid-word. */
const clip = (text: string) =>
  text.length > 70 ? `${text.slice(0, 70).replace(/\s+\S*$/, "")}...` : text;

export async function renderCard(card: Card): Promise<Buffer> {
  const logo = await image("/branding/logo-icon.svg", 64);
  const tree = h(
    "div",
    {
      width: WIDTH,
      height: HEIGHT,
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "64px 72px",
      backgroundColor: "#020617",
      backgroundImage: `url(${await backdrop(card.background ?? "aurora")})`,
      backgroundSize: `${WIDTH}px ${HEIGHT}px`,
      fontFamily: "Inter",
      color: "#ffffff",
    },
    [
      h("div", { alignItems: "center", gap: 16 }, [
        h("img", { width: 44, height: 44 }, undefined, { src: logo }),
        h("div", { fontSize: 32, fontWeight: 700, letterSpacing: -1 }, "DSUI"),
        ...(card.kicker
          ? [
              h(
                "div",
                {
                  fontSize: 22,
                  color: "#93c5fd",
                  marginLeft: 24,
                  letterSpacing: 2,
                },
                card.kicker,
              ),
            ]
          : []),
      ]),
      h(
        "div",
        {
          width: 1056,
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 40,
        },
        [
          h(
            "div",
            {
              flexDirection: "column",
              width: card.visual.kind === "prices" ? 540 : 600,
              flexShrink: 0,
            },
            [
              h(
                "div",
                {
                  fontSize: card.title.length > 22 ? 64 : 84,
                  fontWeight: 700,
                  letterSpacing: -3,
                  lineHeight: 1.05,
                },
                card.title,
              ),
              h(
                "div",
                {
                  fontSize: 32,
                  color: "#94a3b8",
                  marginTop: 22,
                  lineHeight: 1.3,
                },
                clip(card.subtitle),
              ),
            ],
          ),
          await visual(card),
        ],
      ),
      h("div", { fontSize: 22, color: "#64748b" }, "dsui.northgraindata.com"),
    ],
  );
  const svg = await satori(tree as never, {
    width: WIDTH,
    height: HEIGHT,
    fonts: await fonts(),
  });
  return Buffer.from(
    new Resvg(svg, { fitTo: { mode: "width", value: WIDTH } }).render().asPng(),
  );
}
