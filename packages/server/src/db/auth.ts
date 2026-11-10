import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import {
  AUTH_KEY_BASE64_LENGTH,
  SALT_BASE64_LENGTH,
  WRAPPED_DEK_BASE64_LENGTH,
  fromBase64,
  toBase64,
} from "@journal/common";
import { AppUserTable, Insert, Select, smartClient } from "@journal/db";
import { z } from "zod";

import { Conflict, NotFound } from "../errors.js";

const SCRYPT_KEY_BYTES = 64;
const SERVER_SALT_BYTES = 16;

const scryptAsync = promisify(scrypt);

export const setupSchema = z.object({
  salt: z.base64().length(SALT_BASE64_LENGTH),
  authKey: z.base64().length(AUTH_KEY_BASE64_LENGTH),
  wrappedDek: z.base64().length(WRAPPED_DEK_BASE64_LENGTH),
});

export const loginSchema = z.object({
  authKey: z.base64().length(AUTH_KEY_BASE64_LENGTH),
});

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

/** Before setup there is no salt: a 404. */
export const getSalt = async (): Promise<string> => {
  using client = await smartClient();
  const row = await Select(AppUserTable.c.salt).from(AppUserTable).opt(client);
  if (row === undefined) throw new NotFound("Not set up");

  return row.salt;
};

/**
 * Creates the one user. Once a user exists this is a 409, checked before the
 * scrypt hash is spent; the primary key refuses a second row in a race.
 */
export const createUser = async (
  input: z.infer<typeof setupSchema>,
): Promise<void> => {
  if (await isSetUp()) throw new Conflict("Already set up");

  const serverSalt = randomBytes(SERVER_SALT_BYTES);
  const hash = await hashAuthKey(input.authKey, serverSalt);

  using client = await smartClient();
  await Insert(AppUserTable)
    .values({
      salt: input.salt,
      auth_hash: toBase64(hash),
      auth_hash_salt: toBase64(serverSalt),
      wrapped_dek: input.wrappedDek,
    })
    .execute(client);
};

/** Returns the wrapped DEK when `authKey` matches, otherwise undefined. */
export const verifyLogin = async (
  input: z.infer<typeof loginSchema>,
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
