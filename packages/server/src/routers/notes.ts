import { Hono } from "hono";

import {
  deleteNote,
  listNotes,
  saveNote,
  saveNoteSchema,
} from "../db/notes.js";
import { idParamSchema, validate } from "../validators.js";

export const notesRouter = new Hono()
  .get("/notes", async (c) => {
    const notes = await listNotes();
    return c.json(notes);
  })
  .put(
    "/notes/:id",
    validate("param", idParamSchema),
    validate("json", saveNoteSchema),
    async (c) => {
      const note = await saveNote(c.req.valid("param").id, c.req.valid("json"));
      return c.json(note);
    },
  )
  .delete("/notes/:id", validate("param", idParamSchema), async (c) => {
    await deleteNote(c.req.valid("param").id);
    return c.body(null, 204);
  });
