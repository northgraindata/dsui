import { z } from "astro/zod";
export const featureIconSchema = z.enum([
  "grid",
  "play",
  "history",
  "search",
  "code",
  "shield",
  "server",
  "spark",
  "graph",
  "file",
  "chat",
  "target",
  "gift",
  "calendar",
  "check",
]);
export type FeatureIcon = z.infer<typeof featureIconSchema>;
export const featureIconPaths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  play: "m9 5 10 7-10 7z",
  history: "M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v5l3 2",
  search: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  code: "m8 5-7 7 7 7 m8-14 7 7-7 7 m-3-18-2 22",
  shield: "M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6z m-5 10 3 3 7-7",
  server: "M3 3h18v7H3z M3 14h18v7H3z M7 6h.01 M7 17h.01",
  spark: "m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
  graph: "M5 5h14 M5 19h14 M12 5v14 M2 2h6v6H2z M16 16h6v6h-6z",
  file: "M14 2H4v20h16V8z M14 2v6h6 M8 13h8 M8 17h6",
  chat: "M3 4h18v13H9l-6 4z M8 9h8 M8 13h5",
  target:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 12h.01",
  gift: "M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8C9 8 7 7 7 5s3-3 5 3c2-6 5-5 5-3s-2 3-5 3",
  calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  check: "m4 12 5 5L20 6",
};
