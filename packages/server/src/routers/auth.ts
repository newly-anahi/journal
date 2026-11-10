import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";

import {
  createUser,
  getSalt,
  isSetUp,
  loginSchema,
  setupSchema,
  verifyLogin,
} from "../db/auth.js";
import { endSession, isSignedIn, startSession } from "../session.js";

export const authRouter = new Hono()
  .get("/auth/status", async (c) => {
    const setUp = await isSetUp();
    const signedIn = await isSignedIn(c);
    return c.json({ setUp, signedIn });
  })
  .get("/auth/salt", async (c) => {
    const salt = await getSalt();
    if (salt === undefined) return c.json({ error: "Not set up" }, 404);
    return c.json({ salt });
  })
  .post("/auth/setup", zValidator("json", setupSchema), async (c) => {
    const created = await createUser(c.req.valid("json"));
    if (!created) return c.json({ error: "Already set up" }, 409);
    return c.body(null, 204);
  })
  .post("/auth/login", zValidator("json", loginSchema), async (c) => {
    const wrappedDek = await verifyLogin(c.req.valid("json"));
    if (wrappedDek === undefined) {
      return c.json({ error: "Wrong passphrase" }, 401);
    }

    await startSession(c);
    return c.json({ wrappedDek }, 200);
  })
  .post("/auth/logout", (c) => {
    endSession(c);
    return c.body(null, 204);
  });
