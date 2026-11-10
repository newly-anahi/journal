// Browser-safe crypto for the passphrase: one passphrase yields an `authKey`
// the server verifies and a `wrapKey` that never leaves the device, which
// wraps the random data-encryption key (DEK). Uses the global WebCrypto, so
// it runs unchanged in browsers and Node.

const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const AUTH_INFO = "journal/auth-key/v1";
const WRAP_INFO = "journal/wrap-key/v1";

const subtle = globalThis.crypto.subtle;

// Node's types declare `CryptoKey` as a value only, the browser's as a type,
// so the shared name is read off a signature both agree on.
export type Key = Awaited<ReturnType<typeof subtle.importKey>>;
const encoder = new TextEncoder();

export type DerivedKeys = {
  /** Base64 of 32 raw bytes, sent to the server to prove the passphrase. */
  authKey: string;
  /** AES-KW key that wraps and unwraps the DEK. Non-extractable. */
  wrapKey: Key;
};

// ============= Base64 =============

export const toBase64 = (bytes: Uint8Array): string => {
  return btoa(String.fromCharCode(...bytes));
};

export const fromBase64 = (value: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
};

// ============= Keys =============

export const generateSalt = (): string => {
  return toBase64(
    globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES)),
  );
};

const deriveMasterKey = async (
  passphrase: string,
  salt: string,
): Promise<Key> => {
  const passphraseKey = await subtle.importKey(
    "raw",
    encoder.encode(passphrase.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveBits"],
  );

  const masterBits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: fromBase64(salt),
      iterations: PBKDF2_ITERATIONS,
    },
    passphraseKey,
    256,
  );

  return subtle.importKey("raw", masterBits, "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
};

/** Slow by design (600k PBKDF2 rounds): call once per login, not per request. */
export const deriveKeys = async (
  passphrase: string,
  salt: string,
): Promise<DerivedKeys> => {
  const masterKey = await deriveMasterKey(passphrase, salt);

  // Distinct `info` labels make the two outputs independent: the server
  // learns nothing about wrapKey from authKey.
  const hkdf = { name: "HKDF", hash: "SHA-256", salt: new Uint8Array() };

  const authBits = await subtle.deriveBits(
    { ...hkdf, info: encoder.encode(AUTH_INFO) },
    masterKey,
    256,
  );

  const wrapKey = await subtle.deriveKey(
    { ...hkdf, info: encoder.encode(WRAP_INFO) },
    masterKey,
    { name: "AES-KW", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );

  return { authKey: toBase64(new Uint8Array(authBits)), wrapKey };
};

/** A fresh AES-256-GCM key. Extractable only so {@link wrapDek} can wrap it at setup. */
export const generateDek = async (): Promise<Key> => {
  return subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
};

/** Returns the DEK wrapped by `wrapKey`, as base64. */
export const wrapDek = async (dek: Key, wrapKey: Key): Promise<string> => {
  const wrapped = await subtle.wrapKey("raw", dek, wrapKey, "AES-KW");
  return toBase64(new Uint8Array(wrapped));
};

/**
 * Returns the DEK as a non-extractable key. A wrong `wrapKey` (wrong
 * passphrase) or tampered input throws, since AES-KW checks integrity.
 */
export const unwrapDek = async (
  wrappedDek: string,
  wrapKey: Key,
): Promise<Key> => {
  return subtle.unwrapKey(
    "raw",
    fromBase64(wrappedDek),
    wrapKey,
    "AES-KW",
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};
