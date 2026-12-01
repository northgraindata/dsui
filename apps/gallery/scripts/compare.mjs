// Puts an approved prototype page beside the built adapter page in one image.
// Needs `bun run gallery:dev` and a current `bun run fixtures:build`.
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "@playwright/test";

const [adapter, prototypePath, builtPath, output] = process.argv.slice(2);
if (!output) {
  console.error(
    "usage: bun run compare <adapter> <prototype path> <built path> <out.png>\n" +
      "example: bun run compare duckdb /sql /query /tmp/sql.png",
  );
  process.exit(1);
}

const origin = process.env.GALLERY_URL ?? "http://localhost:5180";
const page = (path, query) =>
  `${origin}/services/${adapter}${path === "/" ? "" : path}?${query}`;
const sides = [
  ["prototype", page(prototypePath, "design=new&shell=1")],
  // `toolbar=0` shows the adapter as built. Never add it to the prototype.
  ["built", page(builtPath, "design=old&shell=1&toolbar=0")],
];

const browser = await chromium.launch();
const shots = [];
let failed = false;
for (const [name, url] of sides) {
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  tab.on("pageerror", (error) => errors.push(error.message));
  tab.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await tab.goto(url);
  // The sidebar names the connection once the page's shell has drawn.
  const ready = await tab
    .getByText("Back to home")
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30_000 })
    .then(() => true)
    .catch(() => false);
  // The page's data arrives after the shell.
  await tab.waitForTimeout(2000);
  await tab.addStyleTag({ content: ".gallery-toolbar{display:none}" });
  if (!ready || errors.length) {
    failed = true;
    // React prefixes its report with format strings; show the error itself.
    const error = errors
      .join("\n")
      .split("\n")
      .find((line) => line.includes("Error"));
    console.error(
      `${name}: ${error?.trim() ?? errors[0] ?? "the page did not load"}\n  ${url}`,
    );
  }
  shots.push(await tab.screenshot());
}

const sheet = await browser.newPage({ viewport: { width: 2886, height: 900 } });
await sheet.setContent(
  `<body style="margin:0;display:flex;gap:6px;background:#f0f">${shots
    .map(
      (shot) => `<img src="data:image/png;base64,${shot.toString("base64")}">`,
    )
    .join("")}`,
);
await mkdir(dirname(resolve(output)), { recursive: true });
await sheet.screenshot({ path: resolve(output) });
await browser.close();
console.log(`prototype (left) and built (right): ${resolve(output)}`);
process.exit(failed ? 1 : 0);
