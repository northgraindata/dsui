import type { APIRoute } from "astro";
import { canonicalDocsUrl } from "@/lib/canonical";
import { source } from "@/lib/source";

export const GET: APIRoute = () => {
  const urls = source
    .getPages()
    .map((page) => canonicalDocsUrl(page.url))
    .sort();
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>
`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
