import { z } from "zod";

// Dev-only fallbacks so `yarn dev` works with no .env. Public in the repo, so
// they protect nothing: production refuses to start without real values.
const DEV_SESSION_SECRET = "dev-only-session-secret-not-for-production";
const DEV_DB_PASSWORD = "journal";
const DEV_STORAGE_DIR = "./uploads";

export type Settings = {
  server: {
    port: number;
    /** True when `NODE_ENV` is `production`. */
    production: boolean;
    /**
     * Built client the server serves in production. A relative path resolves
     * against the server's working directory (packages/server).
     */
    clientDir: string;
  };
  auth: {
    sessionSecret: string;
  };
  storage: {
    /** Where recording files and photos live. A relative path resolves against the server's working directory. */
    dir: string;
  };
  db: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  };
};

const settingsSchema: z.ZodType<Settings> = z.object({
  server: z.object({
    port: z.coerce.number().int().default(3000),
    production: z.boolean(),
    clientDir: z.string().default("../client/dist"),
  }),
  auth: z.object({
    sessionSecret: z.string().min(32),
  }),
  storage: z.object({
    dir: z.string(),
  }),
  db: z.object({
    host: z.string().default("localhost"),
    port: z.coerce.number().int().default(5432),
    user: z.string().default("journal"),
    password: z.string(),
    database: z.string().default("journal"),
  }),
});

// Empty-string env vars should fall through to the default, same as unset ones.
const emptyToUndefined = (value: string | undefined): string | undefined => {
  return value === "" ? undefined : value;
};

const production = process.env.NODE_ENV === "production";

// Required in production (no default), a fixed dev default elsewhere.
const requiredInProduction = (
  name: string,
  devDefault: string,
): string | undefined => {
  return (
    emptyToUndefined(process.env[name]) ?? (production ? undefined : devDefault)
  );
};

export const settings: Settings = settingsSchema.parse({
  server: {
    port: emptyToUndefined(process.env.PORT),
    production,
    clientDir: emptyToUndefined(process.env.CLIENT_DIR),
  },
  auth: {
    sessionSecret: requiredInProduction("SESSION_SECRET", DEV_SESSION_SECRET),
  },
  storage: {
    dir: requiredInProduction("STORAGE_DIR", DEV_STORAGE_DIR),
  },
  db: {
    host: emptyToUndefined(process.env.DB_HOST),
    port: emptyToUndefined(process.env.DB_PORT),
    user: emptyToUndefined(process.env.DB_USER),
    password: requiredInProduction("DB_PASSWORD", DEV_DB_PASSWORD),
    database: emptyToUndefined(process.env.DB_NAME),
  },
});
