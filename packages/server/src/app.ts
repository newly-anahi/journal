import { Hono } from "hono";
import { DateTime } from "luxon";

import { requireSession } from "./session.js";
import { authRouter } from "./routers/auth.js";
import { bucketListRouter } from "./routers/bucket-list.js";
import { entriesRouter } from "./routers/entries.js";
import { promptGroupsRouter } from "./routers/prompt-groups.js";
import { promptResponsesRouter } from "./routers/prompt-responses.js";
import { promptsRouter } from "./routers/prompts.js";
import { recordingsRouter } from "./routers/recordings.js";
import { tagsRouter } from "./routers/tags.js";
import { tasksRouter } from "./routers/tasks.js";

// Routes must stay chained off one expression — AppType is inferred from the
// chain, and that inference is what gives the client its typed RPC calls.
// Each domain's routes live in their own routers/<domain>.ts (own chained
// Hono instance, full absolute paths); .route() composition here keeps this
// one expression, just chained hierarchically instead of flatly.
const routes = new Hono()
  .basePath("/api")
  .get("/health", (c) =>
    c.json({
      status: "ok" as const,
      time: DateTime.now().toUTC().toISO(),
    }),
  )
  .route("/", authRouter)
  // Everything registered below this line needs a session; health and
  // /api/auth/* sit above it on purpose.
  .use(requireSession)
  .route("/", entriesRouter)
  .route("/", promptResponsesRouter)
  .route("/", recordingsRouter)
  .route("/", promptGroupsRouter)
  .route("/", promptsRouter)
  .route("/", tasksRouter)
  .route("/", bucketListRouter)
  .route("/", tagsRouter);

export const app = routes;
export type AppType = typeof routes;
