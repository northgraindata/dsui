import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { integrationPageSchema } from "./lib/integration-page-schema";
import { integrationSchema } from "./lib/integration-schema";
import { pluginPageSchema } from "./lib/plugin-page-schema";
import { pluginSchema } from "./lib/plugin-schema";

const integrations = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/integrations" }),
  schema: integrationSchema,
});

const plugins = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/plugins" }),
  schema: pluginSchema,
});

const integrationPages = defineCollection({
  loader: glob({ pattern: "*.yaml", base: "./src/content/integration-pages" }),
  schema: integrationPageSchema,
});

const pluginPages = defineCollection({
  loader: glob({ pattern: "*.yaml", base: "./src/content/plugin-pages" }),
  schema: pluginPageSchema,
});

export const collections = {
  integrations,
  integrationPages,
  plugins,
  pluginPages,
};
