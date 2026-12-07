import { type Catalog, type ModelContext, siteTools } from "../lib/webmcp";

type Entry = Catalog["integrations"][number] | Catalog["plugins"][number];

// The content collections validate these files at build time.
function listings<T extends Entry>(
  files: Record<string, Omit<T, "slug"> & { order: number }>,
) {
  return Object.entries(files)
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([file, entry]) => ({
      ...entry,
      slug: file.slice(file.lastIndexOf("/") + 1, -".json".length),
    }));
}

// WebMCP lives on `document`; earlier Chrome builds put it on `navigator`.
const modelContext =
  (document as Document & { modelContext?: ModelContext }).modelContext ??
  (navigator as Navigator & { modelContext?: ModelContext }).modelContext;

if (modelContext) {
  const catalog: Catalog = {
    integrations: listings<Catalog["integrations"][number]>(
      import.meta.glob("../content/integrations/*.json", {
        eager: true,
        import: "default",
      }),
    ),
    plugins: listings<Catalog["plugins"][number]>(
      import.meta.glob("../content/plugins/*.json", {
        eager: true,
        import: "default",
      }),
    ),
  };
  const controller = new AbortController();
  for (const tool of siteTools(catalog, location.origin, (url) =>
    location.assign(url),
  )) {
    void modelContext.registerTool(tool, { signal: controller.signal });
  }
  // A page kept in the back/forward cache comes back with its tools.
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) controller.abort();
  });
}
