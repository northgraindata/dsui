import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

/*
 * Plugins have a backend, which fixtures do not stand in for. Point this at a
 * running DSUI that loads them, and the shell asks it for everything under
 * `/api/v1/plugins`. Private plugins then never enter this repository.
 */
const pluginServer = process.env.DSUI_GALLERY_PLUGINS;
const pluginProxy = pluginServer
  ? {
      "/api/v1/plugins": {
        target: pluginServer,
        changeOrigin: true,
        // The server accepts writes from its own origin only.
        headers: { origin: new URL(pluginServer).origin },
      },
    }
  : undefined;

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/* A folder of prototypes kept outside this repository, if there is one. */
const privateDir = process.env.DSUI_GALLERY_PRIVATE;

export default defineConfig({
  define: {
    "import.meta.env.VITE_PLUGIN_SERVER": JSON.stringify(pluginServer ?? ""),
  },
  plugins: [tailwindcss(), react(), shaperStub()],
  // The shell renders the real web app, so it serves that app's static files
  // and must share one React copy with it.
  publicDir: "../web/public",
  // Files from the private folder resolve these from here, not from there.
  resolve: {
    dedupe: ["react", "react-dom", "@northgraindata/dsui-ui"],
    alias: {
      "@private-prototypes": privateDir
        ? `${privateDir}/index.ts`
        : local("./src/private-prototypes.ts"),
      "@prototype-shared": local("./src/prototype/shared"),
      "@site-assets": local("../site/public/assets"),
      // A plugin screen mounted from outside takes its dialog from this SDK.
      "@northgraindata/dsui-plugin-sdk/modal": local(
        "../../packages/plugin-sdk/src/modal.ts",
      ),
    },
  },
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
  server: {
    port: 5180,
    strictPort: true,
    proxy: pluginProxy,
    ...(privateDir ? { fs: { allow: [local("../.."), privateDir] } } : {}),
  },
  preview: { port: 5180, strictPort: true },
});
