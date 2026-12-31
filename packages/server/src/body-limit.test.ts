// Guards the upload limits: too low, a full-size photo is never kept.
import { Hono } from "hono";
import { describe, expect, it } from "vitest";

import { limitPhotoUpload, MAX_REQUEST_MS } from "./body-limit.js";

const MB = 1024 * 1024;

const app = new Hono().post("/", limitPhotoUpload, (c) => c.body(null, 201));

// The limit reads the stated length first, so no such body is built.
const send = async (length: number) => {
  const res = await app.request("/", {
    method: "POST",
    headers: { "content-length": String(length) },
    body: "x",
  });
  return res.status;
};

describe("limitPhotoUpload", () => {
  it("takes 50 MB and no more", async () => {
    expect(await send(50 * MB)).toBe(201);
    expect(await send(50 * MB + 1)).toBe(413);
  });

  it("gives the largest one time to arrive on a slow phone", () => {
    // The client's own limit for it, at 50 kB a second.
    const clientMs = 30_000 + ((50 * MB) / 50_000) * 1000;

    expect(MAX_REQUEST_MS).toBeGreaterThan(clientMs);
  });
});
