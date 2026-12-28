import { Hono } from "hono";
import { DateTime } from "luxon";

import { limitBody } from "./body-limit.js";
import { handleError } from "./errors.js";
import { requireSession } from "./session.js";
import { authRouter } from "./routers/auth.js";
import { bucketListRouter } from "./routers/bucket-list.js";
import { entriesRouter } from "./routers/entries.js";
import { eventsRouter } from "./routers/events.js";
import { habitsRouter } from "./routers/habits.js";
import { lessonsRouter } from "./routers/lessons.js";
import { moodsRouter } from "./routers/moods.js";
import { notesRouter } from "./routers/notes.js";
import { notificationsRouter } from "./routers/notifications.js";
import { photosRouter } from "./routers/photos.js";
import { promptGroupsRouter } from "./routers/prompt-groups.js";
import { promptResponsesRouter } from "./routers/prompt-responses.js";
import { promptsRouter } from "./routers/prompts.js";
import { recordingsRouter } from "./routers/recordings.js";
import { tasksRouter } from "./routers/tasks.js";
import { weeksRouter } from "./routers/weeks.js";

// Chain every route off one expression: AppType is inferred from it.
// Each domain's routes live in routers/<domain>.ts (own chained Hono
// instance, full absolute paths), composed here with .route().
export const app = new Hono()
  .basePath("/api")
  .onError(handleError)
  .use(limitBody)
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
  .route("/", photosRouter)
  .route("/", promptGroupsRouter)
  .route("/", promptsRouter)
  .route("/", tasksRouter)
  .route("/", bucketListRouter)
  .route("/", habitsRouter)
  .route("/", notificationsRouter)
  .route("/", moodsRouter)
  .route("/", weeksRouter)
  .route("/", lessonsRouter)
  .route("/", notesRouter)
  .route("/", eventsRouter);

export type AppType = typeof app;
