import { getCollection } from "astro:content";

/** Every listed plugin as a marquee item, in the order of the plugin list. */
export async function pluginMarqueeItems() {
  const plugins = await getCollection("plugins");
  return plugins
    .sort((a, b) => a.data.order - b.data.order)
    .map(({ id, data }) => ({
      name: data.name,
      src: data.icon,
      href: `/product/${id}/`,
    }));
}
