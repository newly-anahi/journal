import { Hono } from "hono";

import { limitPhotoUpload } from "../body-limit.js";
import {
  createPhoto,
  deletePhoto,
  getPhotoImage,
  listPhotosForEntry,
  uploadPhotoSchema,
} from "../db/photos.js";
import { idParamSchema, validate } from "../validators.js";

export const photosRouter = new Hono()
  .get("/entries/:id/photos", validate("param", idParamSchema), async (c) => {
    const photos = await listPhotosForEntry(c.req.valid("param").id);
    return c.json(photos);
  })
  .post(
    "/entries/:id/photos",
    limitPhotoUpload,
    validate("param", idParamSchema),
    validate("form", uploadPhotoSchema),
    async (c) => {
      const photo = await createPhoto(
        c.req.valid("param").id,
        c.req.valid("form"),
      );
      return c.json(photo, 201);
    },
  )
  .get("/photos/:id/image", validate("param", idParamSchema), async (c) => {
    // A 404 throws here, so it never carries the cache header.
    const bytes = await getPhotoImage(c.req.valid("param").id);

    return c.body(bytes, 200, {
      "Content-Type": "application/octet-stream",
      // A photo's bytes never change under its id.
      "Cache-Control": "private, max-age=31536000, immutable",
    });
  })
  .delete("/photos/:id", validate("param", idParamSchema), async (c) => {
    await deletePhoto(c.req.valid("param").id);
    return c.body(null, 204);
  });
