import path from "node:path";

import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { settings } from "@journal/common/node";
import { Hono } from "hono";

import { app } from "./app.js";
import { MAX_REQUEST_MS } from "./body-limit.js";
import { handleNotFound } from "./errors.js";

// serveStatic only takes a root relative to the working directory.
const clientRoot = path.relative(process.cwd(), settings.server.clientDir);

// Wraps `app` rather than extending it, so AppType's chain stays untouched.
// A sub-app's own notFound handler is not carried over by .route(), so the
// JSON 404 for an unknown path is set here, in every environment.
const server = new Hono().route("/", app).notFound(handleNotFound);

if (settings.server.production) {
  // An unknown API path answers the JSON 404, never the SPA's index.html.
  server.all("/api/*", (c) => c.notFound());

  server.use(serveStatic({ root: clientRoot }));

  // A missing model or built file is a 404: a 200 with index.html would be cached as that file.
  server.get("/models/*", (c) => c.notFound());
  server.get("/assets/*", (c) => c.notFound());

  // Client-side routes have no file: every other GET gets index.html.
  server.get(
    "*",
    serveStatic({ root: clientRoot, rewriteRequestPath: () => "/index.html" }),
  );
}

serve(
  {
    fetch: server.fetch,
    port: settings.server.port,
    serverOptions: { requestTimeout: MAX_REQUEST_MS },
  },
  (info) => {
    console.log(`API listening on http://localhost:${info.port}`);
  },
);
