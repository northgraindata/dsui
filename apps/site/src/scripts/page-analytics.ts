// PostHog exists only after the visitor allows measurement, so capturing is a
// no-op until then. Pageviews and referrers come from autocapture.
type Capture = { capture(name: string, props?: object): void };
const capture = (name: string, props?: object) =>
  (window as { posthog?: Capture }).posthog?.capture(name, props);

/** The call to action a link stands for, from where it points. */
const ctaFor = (href: string): string | undefined => {
  const url = new URL(href, location.href);
  if (url.hostname === "cloud.dsui.northgraindata.com") return "cloud";
  if (url.pathname.startsWith("/demo")) return "live_demo";
  if (url.pathname.includes("/docs/getting-started/quickstart"))
    return "get_started";
  if (url.pathname.endsWith("/docs") || url.pathname.includes("/docs/"))
    return "docs";
  if (url.hostname === "github.com" && url.pathname.endsWith("/discussions"))
    return "talk_to_us";
  if (url.hostname === "github.com") return "github";
  return undefined;
};

document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
  if (!link) return;
  const cta = ctaFor(link.href);
  if (!cta) return;
  capture("cta_clicked", {
    cta,
    location: link.dataset.cloudLink ?? link.closest("section")?.id ?? "page",
  });
});

// Which parts of the page people actually reach, once per section per visit.
const seen = new Set<string>();
const sections = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || seen.has(entry.target.id)) continue;
      seen.add(entry.target.id);
      capture("section_viewed", { section: entry.target.id });
    }
  },
  { threshold: 0.4 },
);
document.querySelectorAll("main section[id]").forEach((section) => {
  sections.observe(section);
});
