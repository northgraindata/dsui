import { gsap } from "gsap";
import logo from "./assets/logo-smooth.svg?raw";
import "./loading-preview.css";

const tips = [
  "Tip: Pin your most-used services to keep them one click away.",
  "Did you know? Columnar databases read only the columns your query needs.",
  "Tip: Use the SQL editor to explore your data without leaving DSUI.",
];
let active: AbortController | undefined;
let sequence = 0;
const preferenceKey = "dsui-prototype-loading-animation";
let enabled = true;
try {
  enabled = localStorage.getItem(preferenceKey) !== "off";
} catch {
  // The control still works when browser storage is unavailable.
}
const toggle = document.createElement("button");
toggle.type = "button";
toggle.className = "dsui-loading-toggle";
toggle.setAttribute("role", "switch");
toggle.setAttribute("aria-label", "Loading animation");
function updateToggle() {
  toggle.setAttribute("aria-checked", String(enabled));
  toggle.textContent = `Animation ${enabled ? "on" : "off"}`;
}
updateToggle();
toggle.addEventListener("click", () => {
  enabled = !enabled;
  if (!enabled) active?.abort();
  updateToggle();
  try {
    localStorage.setItem(preferenceKey, enabled ? "on" : "off");
  } catch {
    // Keep the in-memory preference for this preview.
  }
});

function reveal(initial: boolean) {
  active?.abort();
  if (!enabled) return;
  const controller = new AbortController();
  active = controller;
  const overlay = document.createElement("div");
  overlay.className = "dsui-loading-preview";
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-label", "Loading workspace");
  // Inline vectors are rerendered at each viewBox size, rather than enlarging
  // the browser's cached 80px image texture.
  const parsed = new DOMParser().parseFromString(logo, "image/svg+xml");
  const mark = document.importNode(parsed.documentElement, true);
  mark.classList.add("dsui-loading-mark");
  mark.setAttribute("aria-hidden", "true");
  const tip = document.createElement("p");
  tip.textContent =
    tips[sequence++ % tips.length] ?? tips[0] ?? "Loading workspace";
  overlay.append(mark, tip, toggle);
  document.body.append(overlay);
  let timer: ReturnType<typeof setTimeout>;
  let timeline: gsap.core.Timeline | undefined;
  const cleanup = () => {
    clearTimeout(timer);
    timeline?.revert();
    overlay.remove();
  };
  controller.signal.addEventListener("abort", cleanup, { once: true });
  // Wait for the destination's actual shell before starting the reveal.
  const ready = () => {
    if (controller.signal.aborted) return;
    const navLogo = document.querySelector<HTMLImageElement>(
      'a[aria-label="DSUI home"] img',
    );
    if (!navLogo) {
      timer = setTimeout(ready, 50);
      return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    timeline = gsap.timeline({ onComplete: cleanup });
    const hold = initial ? 0.9 : 0.25;
    if (reduced) {
      timeline.to(overlay, { opacity: 0, duration: 0.2 }, hold);
      return;
    }
    // Animate the camera in vector space: the mark stays crisp through the
    // approach. A fifth-power ramp creates the final rush past the viewer.
    const camera = { zoom: 1 };
    const draw = () => {
      const width = 719 / camera.zoom;
      const height = 670 / camera.zoom;
      mark.setAttribute(
        "viewBox",
        `${(719 - width) / 2} ${(670 - height) / 2} ${width} ${height}`,
      );
    };
    timeline
      .fromTo(mark, { opacity: 0 }, { opacity: 1, duration: 0.35 }, 0)
      .to(tip, { opacity: 0, y: -6, duration: 0.2, ease: "power2.out" }, hold)
      .to(
        camera,
        { zoom: 0.94, duration: 0.24, ease: "sine.inOut", onUpdate: draw },
        hold,
      )
      .to(
        camera,
        { zoom: 110, duration: 0.56, ease: "power4.in", onUpdate: draw },
        hold + 0.24,
      )
      .to(mark, { opacity: 0, duration: 0.16, ease: "power2.in" }, hold + 0.64)
      .to(
        overlay,
        { opacity: 0, duration: 0.24, ease: "power2.out" },
        hold + 0.65,
      )
      .fromTo(
        navLogo,
        { x: 7, y: 3, scale: 1.25, rotation: -7 },
        {
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
          duration: 0.65,
          ease: "elastic.out(1, 0.65)",
          clearProps: "transform",
        },
        hold + 0.77,
      );
  };
  ready();
}

reveal(true);
let previous = location.pathname;
function routeChanged() {
  const next = location.pathname;
  if (next === previous) return;
  const service = (path: string) => path.match(/^\/services\/([^/]+)/)?.[1];
  const changedService = service(previous) !== service(next);
  previous = next;
  if (changedService) reveal(false);
}
for (const method of ["pushState", "replaceState"] as const) {
  const original = history[method].bind(history);
  history[method] = (...args: Parameters<History[typeof method]>) => {
    original(args[0], args[1], args[2]);
    routeChanged();
  };
}
window.addEventListener("popstate", routeChanged);
