import type { APIRoute, GetStaticPaths } from "astro";
import { cardPath, cards, renderCard } from "@/lib/og";

export const getStaticPaths: GetStaticPaths = async () => {
  const all = await cards();
  return [...all].map(([pathname, card]) => ({
    params: { slug: cardPath(pathname).slice("/og/".length, -".png".length) },
    props: { card },
  }));
};

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await renderCard(props.card)), {
    headers: { "Content-Type": "image/png" },
  });
