import { bodyLimit } from "hono/body-limit";
import type { MiddlewareHandler } from "hono";

const MAX_JSON_BYTES = 1024 * 1024;
export const MAX_RECORDING_BYTES = 50 * 1024 * 1024;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const UPLOAD_PATH =
  /^\/api\/(entries\/[^/]+\/(recordings|photos)|notes\/[^/]+\/recordings)$/;

// bodyLimit counts bytes as they stream in, so an oversized body is refused
// before it is buffered into memory.
const limitSmallBody = bodyLimit({
  maxSize: MAX_JSON_BYTES,
  onError: (c) => c.json({ error: "Request body is too large" }, 413),
});

/** The limit for one recording upload. */
export const limitRecordingUpload = bodyLimit({
  maxSize: MAX_RECORDING_BYTES,
  onError: (c) => c.json({ error: "Recording is too large" }, 413),
});

/** The limit for one photo upload. */
export const limitPhotoUpload = bodyLimit({
  maxSize: MAX_PHOTO_BYTES,
  onError: (c) => c.json({ error: "Photo is too large" }, 413),
});

/** 1 MB on every request except a file upload, which has its own, larger limit. */
export const limitBody: MiddlewareHandler = async (c, next) => {
  const isUpload = c.req.method === "POST" && UPLOAD_PATH.test(c.req.path);
  if (isUpload) return next();

  return limitSmallBody(c, next);
};
