import { settings } from "@journal/common/node";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { DateTime } from "luxon";

const COOKIE_NAME = "session";
const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;

// The cookie value is its own expiry (epoch ms). The signature covers the
// value, so a client can't extend a session by editing the cookie's
// Max-Age; the server rejects a value that is past.
const isUnexpired = (value: string | false | undefined): boolean => {
  if (typeof value !== "string") return false;
  return Number(value) > DateTime.now().toMillis();
};

export const isSignedIn = async (c: Context): Promise<boolean> => {
  const value = await getSignedCookie(
    c,
    settings.auth.sessionSecret,
    COOKIE_NAME,
  );
  return isUnexpired(value);
};

export const startSession = async (c: Context): Promise<void> => {
  const expiresAt = DateTime.now().plus({ days: SESSION_DAYS }).toMillis();

  await setSignedCookie(
    c,
    COOKIE_NAME,
    String(expiresAt),
    settings.auth.sessionSecret,
    {
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
      path: "/",
      maxAge: SESSION_SECONDS,
    },
  );
};

export const endSession = (c: Context): void => {
  deleteCookie(c, COOKIE_NAME, { path: "/", secure: true });
};

export const requireSession: MiddlewareHandler = async (c, next) => {
  if (!(await isSignedIn(c))) return c.json({ error: "Unauthorized" }, 401);
  await next();
};
