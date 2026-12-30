import { Hono } from "hono";

import { limitRecordingUpload } from "../body-limit.js";
import {
  createNoteRecording,
  createRecording,
  deleteRecording,
  getRecordingAudio,
  listRecordingsForEntry,
  listRecordingsForNote,
  listTranscripts,
  updateRecording,
  updateRecordingSchema,
  uploadNoteRecordingSchema,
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
    limitRecordingUpload,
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
  .get("/notes/:id/recordings", validate("param", idParamSchema), async (c) => {
    const recordings = await listRecordingsForNote(c.req.valid("param").id);
    return c.json(recordings);
  })
  .post(
    "/notes/:id/recordings",
    limitRecordingUpload,
    validate("param", idParamSchema),
    validate("form", uploadNoteRecordingSchema),
    async (c) => {
      const recording = await createNoteRecording(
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
    return c.body(bytes, 200, {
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
