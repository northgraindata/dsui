import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Connect, defineConfig, type Plugin } from "vite";

/** Serves the stand-in for Shaper's embed script, in the gallery alone. */
function shaperStub(): Plugin {
  const serve: Connect.NextHandleFunction = (request, response, next) => {
    if (request.url !== "/shaper-stub/embed/shaper.js") return next();
    response.setHeader("content-type", "text/javascript");
    // The frame has no origin of its own.
    response.setHeader("access-control-allow-origin", "*");
    response.end(
      readFileSync(new URL("./stubs/shaper-embed.js", import.meta.url)),
    );
  };
  return {
    name: "shaper-embed-stub",
    configureServer: (server) => {
      server.middlewares.use(serve);
    },
    configurePreviewServer: (server) => {
      server.middlewares.use(serve);
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), react(), shaperStub()],
  // The shell renders the real web app, so it serves that app's static files
  // and must share one React copy with it.
  publicDir: "../web/public",
  resolve: { dedupe: ["react", "react-dom"] },
  // The app is loaded on demand. Without it here, the first visit makes Vite
  // re-bundle dependencies mid-session, which loads a second React.
  optimizeDeps: {
    entries: [
      "index.html",
      "../web/src/main.tsx",
      "src/harness/*.tsx",
      "src/prototype/airflow/main.tsx",
    ],
  },
  server: { port: 5180, strictPort: true },
  preview: { port: 5180, strictPort: true },
});
