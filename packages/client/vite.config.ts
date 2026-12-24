import vue from "@vitejs/plugin-vue";
import { defaultClientConditions, defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Copied from ui-common's _palette.scss and index.html's theme-color metas; change all three together. Light "bg" for the splash screen, dark "bg"
// for the title bar (the manifest has one theme color, and the app is mostly
// used at night).
const LIGHT_BG = "#ede1c4";
const DARK_BG = "#1b1714";

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Journal",
        short_name: "Journal",
        display: "standalone",
        start_url: "/",
        scope: "/",
        theme_color: DARK_BG,
        background_color: LIGHT_BG,
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // The app shell only. No runtimeCaching: nothing else is ever stored
        // or answered by the service worker, /api included.
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        // Speech is large and most visits never transcribe: keep its files out of the precache.
        globIgnores: [
          "**/transcriber.worker-*.js",
          "**/ort-wasm-*",
          "models/**",
        ],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    // transformers asks for the WebGPU engine: give it the plain WASM one, the only one we serve.
    alias: { "onnxruntime-web/webgpu": "onnxruntime-web/wasm" },
    // Leaves the engine's files out of its JavaScript: the worker passes their URLs in.
    conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions],
  },
  worker: { format: "es" },
  optimizeDeps: {
    // CSS, not JS: the dep optimizer would wrongly pre-bundle it.
    exclude: ["@journal/ui-common/styles"],
  },
  server: {
    proxy: {
      // Same-origin in dev: the client calls /api/*, Vite forwards to Hono.
      "/api": "http://localhost:3000",
    },
  },
});
