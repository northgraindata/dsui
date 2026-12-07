// biome-ignore-all lint/complexity: a one-off tool whose in-page function must stay self-contained
/**
 * Snapshots real screens of the running product into the site.
 *
 * For each target it opens the page in headless Chrome, takes the element's
 * markup and only the CSS rules that apply to it, and writes both to
 * src/generated/product-ui. The site then shows the product's own markup and
 * styles instead of a hand-drawn imitation. Run it with the app and a demo
 * server up (see below) whenever the product UI changes.
 *
 *   bun scripts/capture-product-ui.ts [name ...]
 *
 * APP_URL defaults to http://localhost:5173, CHROME_PATH to Chrome on macOS.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

type Target = {
  name: string;
  path: string;
  /** Runs in the page before the capture, e.g. to open a dialog. */
  steps?: string;
  selector: string;
  /** Window size while capturing; the element keeps its own size. */
  window?: [number, number];
  /** Cuts a long page off here, so a preview shows its top. */
  maxHeight?: number;
  /** Parts of the page to leave out of the picture. */
  drop?: string[];
};

const targets: Target[] = [
  {
    name: "connection-dialog",
    path: "/services/new",
    steps: `(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const button = [...document.querySelectorAll("button,a")].find((b) => /^Connect\\s*\\+?$/.test(b.textContent.trim()));
      button?.click();
      await wait(1200);
    })()`,
    selector: "dialog.connection-dialog",
    window: [1440, 900],
  },
  {
    name: "dbt-doctor",
    path: "/plugins/dbt-doctor/dbt-doctor",
    selector: ".dsui-page",
    window: [1100, 900],
  },
  {
    name: "dex",
    path: "/plugins/dex/dex",
    selector: ".dsui-page",
    window: [1100, 900],
  },
  {
    name: "health",
    path: "/plugins/health/health",
    selector: ".dsui-page",
    window: [1100, 900],
  },
  {
    name: "monitoring",
    path: "/plugins/monitoring/monitoring",
    maxHeight: 640,
    drop: [".dsui-failures"],
    selector: ".dsui-page",
    window: [1100, 900],
  },
  {
    name: "code-repository",
    path: "/plugins/code-repository/overview",
    selector: ".dsui-page",
    window: [1100, 900],
  },
  {
    name: "status-pages",
    path: "/plugins/status-pages/pages/analytics-platform",
    selector: ".dsui-page",
    window: [1100, 900],
  },
];

const APP = process.env.APP_URL ?? "http://localhost:5173";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = join(import.meta.dir, "../src/generated/product-ui");
const PORT = 9444;

/** Runs inside the page. Returns the element's markup and the rules that style it. */
const extract = (
  selector: string,
  scope: string,
  maxHeight: number,
  drop: string[],
) => {
  const root = document.querySelector(selector) as HTMLElement | null;
  if (!root) return { error: `no element for ${selector}` };
  const nodes = [root, ...root.querySelectorAll("*")];
  const strip = (text: string) =>
    text
      .replace(
        /::?(before|after|marker|placeholder|selection|backdrop|file-selector-button)\b/g,
        "",
      )
      .replace(
        /:(hover|focus|focus-visible|focus-within|active|visited|disabled|checked|indeterminate|target)\b(\([^)]*\))?/g,
        "",
      );
  const scopeSelector = (selectorText: string) =>
    selectorText
      .split(/,(?![^(]*\))/)
      .map((part) => part.trim())
      .filter((part) => {
        if (/^(html|body|:root|:host)$/.test(part)) return true;
        const base = strip(part) || "*";
        try {
          return nodes.some((node) => node.matches(base));
        } catch {
          return false;
        }
      })
      .map((part) =>
        /^(html|body|:root|:host)\b/.test(part)
          ? part.replace(/^(html|body|:root|:host)\b/, `.${scope}`)
          : `.${scope} ${part}`,
      )
      .join(", ");
  const out: string[] = [];
  const keyframes = new Set<string>();
  const frames: CSSKeyframesRule[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        const selectorText = scopeSelector(rule.selectorText);
        if (!selectorText) continue;
        let body = rule.style.cssText;
        for (const child of Array.from(rule.cssRules ?? []))
          body += ` ${child.cssText}`;
        out.push(`${selectorText} { ${body} }`);
        const animation = rule.style.animationName;
        if (animation) keyframes.add(animation);
      } else if (rule instanceof CSSMediaRule) {
        if (window.matchMedia(rule.conditionText).matches) walk(rule.cssRules);
      } else if (
        rule instanceof CSSSupportsRule ||
        rule instanceof CSSLayerBlockRule
      ) {
        walk(rule.cssRules);
      } else if (rule instanceof CSSKeyframesRule) {
        frames.push(rule);
      } else if (rule instanceof CSSPropertyRule) {
        out.push(rule.cssText);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules);
    } catch {
      // A sheet from another origin cannot be read.
    }
  }

  for (const frame of frames)
    if (keyframes.has(frame.name)) out.push(frame.cssText);

  const clone = root.cloneNode(true) as HTMLElement;
  const live = [root, ...root.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];
  live.forEach((node, index) => {
    const copy = copies[index] as HTMLElement;
    if (node instanceof HTMLInputElement)
      copy.setAttribute("value", node.value);
    if (node instanceof HTMLInputElement && node.checked)
      copy.setAttribute("checked", "");
    if (node instanceof HTMLTextAreaElement) copy.textContent = node.value;
  });
  for (const node of clone.querySelectorAll(
    ["script", "noscript", ...drop].join(","),
  ))
    node.remove();
  const rect = root.getBoundingClientRect();
  clone.style.width = `${Math.round(rect.width)}px`;
  const height = Math.min(Math.round(rect.height), maxHeight);
  clone.style.height = `${height}px`;
  clone.style.overflow = "hidden";
  clone.style.position = "relative";
  clone.style.inset = "auto";
  clone.style.margin = "0";
  return {
    html: clone.outerHTML,
    css: out.join("\n"),
    width: Math.round(rect.width),
    height,
  };
};

async function capture(target: Target) {
  const [width, height] = target.window ?? [1440, 900];
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless=new",
      "--hide-scrollbars",
      `--remote-debugging-port=${PORT}`,
      `--window-size=${width},${height}`,
      `--user-data-dir=${process.env.TMPDIR ?? "/tmp"}/capture-profile`,
      "about:blank",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  try {
    let page: { webSocketDebuggerUrl: string } | undefined;
    for (let attempt = 0; attempt < 50 && !page; attempt++) {
      try {
        const list = (await (
          await fetch(`http://localhost:${PORT}/json`)
        ).json()) as { type: string; webSocketDebuggerUrl: string }[];
        page = list.find((item) => item.type === "page");
      } catch {
        await Bun.sleep(200);
      }
    }
    if (!page) throw new Error("Chrome did not start");
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve) => {
      socket.onopen = resolve;
    });
    let counter = 0;
    const pending = new Map<
      number,
      (value: {
        result?: { value?: unknown };
        exceptionDetails?: unknown;
      }) => void
    >();
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data as string);
      pending.get(message.id)?.(message.result ?? message.error);
    };
    const send = (method: string, params: object = {}) =>
      new Promise<{ result?: { value?: unknown }; exceptionDetails?: unknown }>(
        (resolve) => {
          const id = ++counter;
          pending.set(id, resolve);
          socket.send(JSON.stringify({ id, method, params }));
        },
      );
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", { url: `${APP}${target.path}` });
    await Bun.sleep(6000);
    // Pages load their data after the first paint; wait until none says so.
    for (let attempt = 0; attempt < 40; attempt++) {
      const state = await send("Runtime.evaluate", {
        expression: `(() => { const el = document.querySelector(${JSON.stringify(target.selector)}); return !!el && !/Loading/i.test(el.textContent ?? ""); })()`,
        returnByValue: true,
      });
      if (state.result?.value === true) break;
      await Bun.sleep(1000);
    }
    if (target.steps)
      await send("Runtime.evaluate", {
        expression: target.steps,
        awaitPromise: true,
      });
    await Bun.sleep(1500);
    const evaluated = await send("Runtime.evaluate", {
      expression: `(${extract.toString()})(${JSON.stringify(target.selector)}, ${JSON.stringify(`ps-${target.name}`)}, ${target.maxHeight ?? 100000}, ${JSON.stringify(target.drop ?? [])})`,
      returnByValue: true,
    });
    const value = evaluated.result?.value as
      | { error: string }
      | { html: string; css: string; width: number; height: number }
      | undefined;
    if (!value || "error" in value)
      throw new Error(value ? value.error : "no result");
    return value;
  } finally {
    chrome.kill();
  }
}

await mkdir(OUT, { recursive: true });
const wanted = process.argv.slice(2);
for (const target of targets.filter(
  (item) => wanted.length === 0 || wanted.includes(item.name),
)) {
  const captured = await capture(target);
  const { css, width, height } = captured;
  // Nothing about the machine that took the picture belongs on a public page.
  const html = captured.html
    .replace(/\/Users\/[^/\s<"]+/g, "/home/dsui")
    .replace(/\/private\/var\/folders\/[^\s<"]*/g, "/tmp/dsui")
    .replace(/\/var\/folders\/[^\s<"]*/g, "/tmp/dsui");
  await writeFile(join(OUT, `${target.name}.html`), html);
  await writeFile(join(OUT, `${target.name}.css`), css);
  await writeFile(
    join(OUT, `${target.name}.json`),
    `${JSON.stringify({ width, height })}\n`,
  );
  console.log(
    `${target.name}: ${width}x${height}, ${html.length} bytes of markup, ${css.length} bytes of css`,
  );
}
process.exit(0);
