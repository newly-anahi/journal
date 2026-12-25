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
import { validate } from "../validators.js";

export const authRouter = new Hono()
  .get("/auth/status", async (c) => {
    const setUp = await isSetUp();
    const signedIn = await isSignedIn(c);
    // The session's days count from the last open.
    if (signedIn) await startSession(c);
    return c.json({ setUp, signedIn });
  })
  .get("/auth/salt", async (c) => {
    const salt = await getSalt();
    return c.json({ salt });
  })
  .post("/auth/setup", validate("json", setupSchema), async (c) => {
    await createUser(c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/auth/login", validate("json", loginSchema), async (c) => {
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
