import { Hono } from "hono";

import { limitUpload } from "../body-limit.js";
import {
  createRecording,
  deleteRecording,
  getRecordingAudio,
  listRecordingsForEntry,
  listTranscripts,
  updateRecording,
  updateRecordingSchema,
  uploadRecordingSchema,
} from "../db/recordings.js";
import { idParamSchema, validate } from "../validators.js";

export const recordingsRouter = new Hono()
  .get(
    "/entries/:id/recordings",
    validate("param", idParamSchema),
    async (c) => {
      const recordings = await listRecordingsForEntry(c.req.valid("param").id);
      return c.json(recordings);
    },
  )
  .post(
    "/entries/:id/recordings",
    limitUpload,
    validate("param", idParamSchema),
    validate("form", uploadRecordingSchema),
    async (c) => {
      const recording = await createRecording(
        c.req.valid("param").id,
        c.req.valid("form"),
      );
      return c.json(recording, 201);
    },
  )
  .get("/recordings/transcripts", async (c) => {
    const transcripts = await listTranscripts();
    return c.json(transcripts);
  })
  .get("/recordings/:id/audio", validate("param", idParamSchema), async (c) => {
    const bytes = await getRecordingAudio(c.req.valid("param").id);

    // Whole file, no Range support: the client decrypts it in one piece.
    return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
      "Content-Type": "application/octet-stream",
    });
  })
  .patch(
    "/recordings/:id",
    validate("param", idParamSchema),
    validate("json", updateRecordingSchema),
    async (c) => {
      const recording = await updateRecording(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(recording);
    },
  )
  .delete("/recordings/:id", validate("param", idParamSchema), async (c) => {
    await deleteRecording(c.req.valid("param").id);
    return c.body(null, 204);
  });
