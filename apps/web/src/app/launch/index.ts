import logo from "./logo.svg?raw";
import { shouldPlay } from "./rule";
import "./launch.css";

/** The shell has this long to appear before the cover is taken away. */
const SHELL_TIMEOUT_MS = 3000;

/**
 * Covers the page while the shell appears, then flies through the mark.
 * Any key or click ends it at once.
 */
function play(): void {
  const cover = document.createElement("div");
  cover.className = "dsui-launch";
  cover.setAttribute("role", "status");
  cover.setAttribute("aria-label", "Loading DSUI");
  const mark = document.importNode(
    new DOMParser().parseFromString(logo, "image/svg+xml").documentElement,
    true,
  );
  mark.setAttribute("aria-hidden", "true");
  cover.append(mark);
  document.body.append(cover);

  let done = false;
  let wait: ReturnType<typeof setTimeout> | undefined;
  let revert: (() => void) | undefined;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(wait);
    revert?.();
    cover.remove();
    window.removeEventListener("pointerdown", finish, true);
    window.removeEventListener("keydown", finish, true);
  };
  window.addEventListener("pointerdown", finish, true);
  window.addEventListener("keydown", finish, true);

  const started = Date.now();
  const reveal = async () => {
    if (done) return;
    const navLogo = document.querySelector('a[aria-label="DSUI home"] img');
    if (!navLogo) {
      // A sign-in page has no shell to land in.
      if (Date.now() - started > SHELL_TIMEOUT_MS) finish();
      else wait = setTimeout(reveal, 50);
      return;
    }
    const { gsap } = await import("gsap");
    if (done) return;
    // The viewBox shrinks, so the vector mark stays sharp as it fills the view.
    const camera = { zoom: 1 };
    const draw = () => {
      const width = 719 / camera.zoom;
      const height = 670 / camera.zoom;
      mark.setAttribute(
        "viewBox",
        `${(719 - width) / 2} ${(670 - height) / 2} ${width} ${height}`,
      );
    };
    const hold = 0.9;
    const timeline = gsap.timeline({ onComplete: finish });
    revert = () => timeline.revert();
    timeline
      .fromTo(mark, { opacity: 0 }, { opacity: 1, duration: 0.35 }, 0)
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
        cover,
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
  reveal().catch(finish);
}

export function launch(): void {
  const wanted = shouldPlay({
    path: window.location.pathname,
    base: import.meta.env.BASE_URL,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  if (wanted) play();
}
