import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { fromBase64, toBase64 } from "@journal/common";
import { AppUserTable, Insert, Select, smartClient } from "@journal/db";
import { z } from "zod";

const SCRYPT_KEY_BYTES = 64;
const SERVER_SALT_BYTES = 16;
const PG_UNIQUE_VIOLATION = "23505";

const scryptAsync = promisify(scrypt);

// Base64 lengths pin the byte sizes the client produces: 16-byte salt,
// 32-byte auth key, 40-byte AES-KW-wrapped 32-byte DEK.
export const setupSchema = z.object({
  salt: z.base64().length(24),
  authKey: z.base64().length(44),
  wrappedDek: z.base64().length(56),
});

type Setup = z.infer<typeof setupSchema>;

export const loginSchema = z.object({
  authKey: z.base64().length(44),
});

type Login = z.infer<typeof loginSchema>;

const hashAuthKey = async (
  authKey: string,
  serverSalt: Uint8Array,
): Promise<Buffer> => {
  return (await scryptAsync(
    fromBase64(authKey),
    serverSalt,
    SCRYPT_KEY_BYTES,
  )) as Buffer;
};

export const isSetUp = async (): Promise<boolean> => {
  using client = await smartClient();
  const row = await Select(AppUserTable.c.id).from(AppUserTable).opt(client);
  return row !== undefined;
};

export const getSalt = async (): Promise<string | undefined> => {
  using client = await smartClient();
  const row = await Select(AppUserTable.c.salt).from(AppUserTable).opt(client);
  return row?.salt;
};

/** Returns false when a user already exists: the primary key refuses a second row, even in a race. */
export const createUser = async (input: Setup): Promise<boolean> => {
  const serverSalt = randomBytes(SERVER_SALT_BYTES);
  const hash = await hashAuthKey(input.authKey, serverSalt);

  using client = await smartClient();

  try {
    await Insert(AppUserTable)
      .values({
        salt: input.salt,
        auth_hash: toBase64(hash),
        auth_hash_salt: toBase64(serverSalt),
        wrapped_dek: input.wrappedDek,
      })
      .execute(client);
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }

  return true;
};

const isUniqueViolation = (error: unknown): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === PG_UNIQUE_VIOLATION
  );
};

/** Returns the wrapped DEK when `authKey` matches, otherwise undefined. */
export const verifyLogin = async (
  input: Login,
): Promise<string | undefined> => {
  using client = await smartClient();
  const user = await Select(...AppUserTable.star)
    .from(AppUserTable)
    .opt(client);
  if (!user) return undefined;

  const expected = fromBase64(user.auth_hash);
  const actual = await hashAuthKey(
    input.authKey,
    fromBase64(user.auth_hash_salt),
  );
  if (!timingSafeEqual(expected, actual)) return undefined;

  return user.wrapped_dek;
};
