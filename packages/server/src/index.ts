import path from "node:path";

import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { settings } from "@journal/common/node";
import { Hono } from "hono";

import { app } from "./app";

// serveStatic only takes a root relative to the working directory.
const clientRoot = path.relative(process.cwd(), settings.server.clientDir);

// Wraps `app` rather than extending it, so AppType's chain stays untouched.
const server = new Hono().route("/", app);

if (process.env.NODE_ENV === "production") {
  // An unknown API path answers JSON, never the SPA's index.html.
  server.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  server.use(serveStatic({ root: clientRoot }));

  // Client-side routes have no file: every other GET gets index.html.
  server.get(
    "*",
    serveStatic({ root: clientRoot, rewriteRequestPath: () => "/index.html" }),
  );
}

serve({ fetch: server.fetch, port: settings.server.port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
