import { z } from "zod";

// Dev-only fallback so `yarn dev` works with no .env. Public in the repo, so
// it protects nothing: production refuses to start without a real secret.
const DEV_SESSION_SECRET = "dev-only-session-secret-not-for-production";

const settingsSchema = z.object({
  server: z.object({
    port: z.coerce.number().int().default(3000),
    // Built client the server serves in production. A relative path resolves
    // against the server's working directory (packages/server).
    clientDir: z.string().default("../client/dist"),
  }),
  auth: z.object({
    sessionSecret: z.string().min(32),
  }),
  storage: z.object({
    // Where recording files live. A relative path resolves against the
    // server's working directory.
    dir: z.string().default("./uploads"),
  }),
  db: z.object({
    host: z.string().default("localhost"),
    port: z.coerce.number().int().default(5432),
    user: z.string().default("journal"),
    password: z.string().default("journal"),
    database: z.string().default("journal"),
  }),
});

export type Settings = z.infer<typeof settingsSchema>;

// Empty-string env vars should fall through to the default, same as unset ones.
const emptyToUndefined = (value: string | undefined) =>
  value ? value : undefined;

// Required in production (no default), a fixed dev default elsewhere.
const sessionSecret =
  emptyToUndefined(process.env.SESSION_SECRET) ??
  (process.env.NODE_ENV === "production" ? undefined : DEV_SESSION_SECRET);

export const settings: Settings = settingsSchema.parse({
  server: {
    port: emptyToUndefined(process.env.PORT),
    clientDir: emptyToUndefined(process.env.CLIENT_DIR),
  },
  auth: {
    sessionSecret,
  },
  storage: {
    dir: emptyToUndefined(process.env.STORAGE_DIR),
  },
  db: {
    host: emptyToUndefined(process.env.DB_HOST),
    port: emptyToUndefined(process.env.DB_PORT),
    user: emptyToUndefined(process.env.DB_USER),
    password: emptyToUndefined(process.env.DB_PASSWORD),
    database: emptyToUndefined(process.env.DB_NAME),
  },
});
