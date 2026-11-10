import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import {
  createRecording,
  deleteRecording,
  getRecordingAudio,
  idParamSchema,
  listRecordingsForEntry,
  MAX_UPLOAD_BYTES,
  uploadRecordingSchema,
} from "../db/recordings.js";

// Counts bytes as they stream in, so an oversized upload is refused before
// it is buffered into memory.
const limitUpload = bodyLimit({
  maxSize: MAX_UPLOAD_BYTES,
  onError: (c) => c.json({ error: "Recording is too large" }, 413),
});

export const recordingsRouter = new Hono()
  .get(
    "/entries/:id/recordings",
    zValidator("param", idParamSchema),
    async (c) => {
      const recordings = await listRecordingsForEntry(c.req.valid("param").id);
      return c.json(recordings);
    },
  )
  .post(
    "/entries/:id/recordings",
    limitUpload,
    zValidator("param", idParamSchema),
    zValidator("form", uploadRecordingSchema),
    async (c) => {
      const recording = await createRecording(
        c.req.valid("param").id,
        c.req.valid("form"),
      );
      if (recording === "entry-not-found") {
        return c.json({ error: "Not found" }, 404);
      }
      if (recording === "prompt-response-not-found") {
        return c.json({ error: "No such prompt on this entry" }, 400);
      }
      return c.json(recording, 201);
    },
  )
  .get(
    "/recordings/:id/audio",
    zValidator("param", idParamSchema),
    async (c) => {
      const bytes = await getRecordingAudio(c.req.valid("param").id);
      if (!bytes) return c.json({ error: "Not found" }, 404);

      // Whole file, no Range support: the client decrypts it in one piece.
      return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
        "Content-Type": "application/octet-stream",
      });
    },
  )
  .delete("/recordings/:id", zValidator("param", idParamSchema), async (c) => {
    await deleteRecording(c.req.valid("param").id);
    return c.body(null, 204);
  });
