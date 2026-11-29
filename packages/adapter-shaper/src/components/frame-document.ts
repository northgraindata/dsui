/*
 * The document Shaper draws a dashboard in. It runs in a sandboxed frame with
 * no origin of its own, so Shaper's script can neither read DSUI's page nor
 * send requests as the reader. All it is ever given is a token for the one
 * dashboard it shows.
 */

/** No `allow-same-origin`: that would undo the whole isolation. */
export const FRAME_SANDBOX =
  "allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox";

export interface FrameColors {
  background: string;
  surface: string;
  raised: string;
  border: string;
  text: string;
  textSecondary: string;
  accent: string;
}

export interface FrameOptions {
  baseUrl: string;
  dashboardId: string;
  /** Only messages carrying it are answered. */
  channel: string;
  variables: Record<string, unknown>;
  colors: FrameColors;
}

/** Safe inside a script element: nothing can close it early. */
const literal = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c");

const attribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** A colour is dropped unless it is plainly one, so it cannot add CSS. */
const colour = (value: string) =>
  /^(#[\da-f]{3,8}|rgba?\([\d\s.,%/]+\))$/i.test(value.trim())
    ? value.trim()
    : "inherit";

export function frameDocument({
  baseUrl,
  dashboardId,
  channel,
  variables,
  colors,
}: FrameOptions): string {
  const address = new URL(baseUrl);
  if (address.protocol !== "http:" && address.protocol !== "https:")
    throw new Error("The Shaper address must start with http or https");
  const base = address.href.endsWith("/") ? address.href : `${address.href}/`;
  const theme = Object.entries({
    "background-color": colors.surface,
    "background-color-secondary": colors.background,
    "background-color-alternate": colors.raised,
    "border-color": colors.border,
    "text-color": colors.text,
    "text-color-secondary": colors.textSecondary,
    "primary-color": colors.accent,
  })
    // Shaper's CSS follows the system's theme, which a page cannot override,
    // so both of its themes are given DSUI's colours.
    .flatMap(([name, value]) =>
      ["--shaper-", "--shaper-dark-mode-"].map(
        (prefix) => `${prefix}${name}:${colour(value)} !important;`,
      ),
    )
    .join("");
  const options = literal({ baseUrl: base, dashboardId, channel, variables });
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>:root{color-scheme:dark;${theme}}html,body{margin:0;background:transparent}#dashboard{min-height:200px}</style>
</head>
<body>
<div id="dashboard" style="height:auto"></div>
<script>
const options = ${options};
const send = (message) => parent.postMessage({ ...message, channel: options.channel }, "*");
// A sandboxed frame may not open a save dialog; without it Shaper downloads the plain way.
delete window.showSaveFilePicker;
// Charts pick their text colours from this; DSUI is dark whatever the system prefers.
const match = window.matchMedia.bind(window);
window.matchMedia = (query) => query.includes("prefers-color-scheme: dark")
  ? { matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
  : match(query);
let waiting = [];
addEventListener("message", (event) => {
  if (event.source !== parent || event.data?.channel !== options.channel) return;
  const asked = waiting;
  waiting = [];
  for (const [resolve, reject] of asked)
    event.data.token ? resolve(event.data.token) : reject(new Error(event.data.error || "No access to this dashboard"));
});
function start() {
  window.shaper.dashboard({
    container: document.getElementById("dashboard"),
    baseUrl: options.baseUrl,
    dashboardId: options.dashboardId,
    vars: options.variables,
    getJwt: () => new Promise((resolve, reject) => {
      waiting.push([resolve, reject]);
      send({ type: "token" });
    }),
    onVarsChanged: (variables) => send({ type: "variables", variables }),
  });
  send({ type: "ready" });
  new ResizeObserver(() => send({ type: "height", height: document.body.scrollHeight })).observe(document.body);
}
</script>
<script src="${attribute(`${base}embed/shaper.js`)}" onload="start()" onerror="send({ type: 'unreachable' })"></script>
</body>
</html>`;
}
