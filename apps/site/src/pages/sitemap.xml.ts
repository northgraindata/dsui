import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { draftPaths } from "../lib/drafts";

// Every page without a route parameter is listed, so a new one cannot be missed.
const fixed = Object.keys(import.meta.glob("./**/*.astro"))
  .filter((file) => !file.includes("[") && file !== "./404.astro")
  .map((file) => file.slice(1).replace(/(index)?\.astro$/, ""))
  .map((path) => (path.endsWith("/") ? path : `${path}/`))
  .filter((path) => !draftPaths.includes(path));

export const GET: APIRoute = async ({ site }) => {
  const pages = await getCollection("integrationPages");
  const plugins = await getCollection("pluginPages");
  const paths = [
    ...fixed.sort(),
    ...pages.map(({ id }) => `/integrations/${id}/`).sort(),
    ...plugins.map(({ id }) => `/product/${id}/`).sort(),
  ];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`).join("\n")}
</urlset>
`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
