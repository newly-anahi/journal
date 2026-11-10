// Browser-safe crypto for the passphrase: one passphrase yields an `authKey`
// the server verifies and a `wrapKey` that never leaves the device, which
// wraps the random data-encryption key (DEK).

// The count isn't stored per user, and no passphrase change or re-wrap exists:
// raising the count (or changing the passphrase) has no supported path today.
const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;
const KEY_BYTES = KEY_BITS / 8;
const AES_KW_OVERHEAD_BYTES = 8;
const BASE64_CHUNK_BYTES = 0x8000;
const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const MIN_CIPHERTEXT_BYTES = IV_BYTES + GCM_TAG_BYTES;
const BASE64_BITS_PER_CHAR = 6;
const CIPHERTEXT_PREFIX = "v1.";
const AUTH_INFO = "journal/auth-key/v1";
const WRAP_INFO = "journal/wrap-key/v1";

const subtle = globalThis.crypto.subtle;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Unpadded base64 characters needed to carry the minimum ciphertext.
const MIN_CIPHERTEXT_CHARS = Math.ceil(
  (MIN_CIPHERTEXT_BYTES * 8) / BASE64_BITS_PER_CHAR,
);
// The server's SQL CHECKs repeat this shape as a Postgres regex.
const CIPHERTEXT_PATTERN = new RegExp(
  `^${CIPHERTEXT_PREFIX.replace(".", "\\.")}[A-Za-z0-9+/]{${MIN_CIPHERTEXT_CHARS},}={0,2}$`,
);

const base64Length = (bytes: number): number => {
  return Math.ceil(bytes / 3) * 4;
};

// What crosses the wire, so the server can pin the sizes the client produces.
export const SALT_BASE64_LENGTH = base64Length(SALT_BYTES);
export const AUTH_KEY_BASE64_LENGTH = base64Length(KEY_BYTES);
export const WRAPPED_DEK_BASE64_LENGTH = base64Length(
  KEY_BYTES + AES_KW_OVERHEAD_BYTES,
);

// Node's types declare `CryptoKey` as a value only, the browser's as a type,
// so the shared name is read off a signature both agree on.
export type Key = Awaited<ReturnType<typeof subtle.importKey>>;

/** The AES-GCM key that encrypts every stored value. */
export type Dek = Key & { readonly __brand: "Dek" };

/** The AES-KW key derived from the passphrase, used only to wrap the {@link Dek}. */
export type WrapKey = Key & { readonly __brand: "WrapKey" };

export type DerivedKeys = {
  /** Base64 of 32 raw bytes, sent to the server to prove the passphrase. */
  authKey: string;
  /** Non-extractable. */
  wrapKey: WrapKey;
};

// ============= Base64 =============

// Chunked: spreading a large array into `fromCharCode` overflows the call stack.
export const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";

  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_BYTES) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK_BYTES));
  }

  return btoa(binary);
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
    KEY_BITS,
  );

  return subtle.importKey("raw", masterBits, "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
};

/** Slow by design: call once per login, not per request. */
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
    KEY_BITS,
  );

  const wrapKey = (await subtle.deriveKey(
    { ...hkdf, info: encoder.encode(WRAP_INFO) },
    masterKey,
    { name: "AES-KW", length: KEY_BITS },
    false,
    ["wrapKey", "unwrapKey"],
  )) as WrapKey;

  return { authKey: toBase64(new Uint8Array(authBits)), wrapKey };
};

/** A fresh AES-256-GCM key, extractable only so {@link wrapDek} can wrap it. */
export const generateDek = async (): Promise<Dek> => {
  const dek = await subtle.generateKey(
    { name: "AES-GCM", length: KEY_BITS },
    true,
    ["encrypt", "decrypt"],
  );

  return dek as Dek;
};

/** Returns the DEK wrapped by `wrapKey`, as base64. */
export const wrapDek = async (dek: Dek, wrapKey: WrapKey): Promise<string> => {
  const wrapped = await subtle.wrapKey("raw", dek, wrapKey, "AES-KW");
  return toBase64(new Uint8Array(wrapped));
};

/**
 * Returns the DEK as a non-extractable key. A wrong `wrapKey` (wrong
 * passphrase) or tampered input throws, since AES-KW checks integrity.
 */
export const unwrapDek = async (
  wrappedDek: string,
  wrapKey: WrapKey,
): Promise<Dek> => {
  const dek = await subtle.unwrapKey(
    "raw",
    fromBase64(wrappedDek),
    wrapKey,
    "AES-KW",
    { name: "AES-GCM", length: KEY_BITS },
    false,
    ["encrypt", "decrypt"],
  );

  return dek as Dek;
};

// ============= Encryption =============

// No AAD: ciphertext is copied between rows (`prompt.text` to
// `prompt_response.prompt_text`), so it can't be bound to its row.

/** Encrypts with a fresh random IV: `iv || ciphertext+tag`. */
export const encryptBytes = async (
  dek: Dek,
  plaintext: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> => {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encrypted = await subtle.encrypt(
    { name: "AES-GCM", iv },
    dek,
    new Uint8Array(plaintext),
  );

  const result = new Uint8Array(IV_BYTES + encrypted.byteLength);
  result.set(iv);
  result.set(new Uint8Array(encrypted), IV_BYTES);

  return result;
};

/** A wrong key, tampered bytes, or input too short to be ciphertext throws. */
export const decryptBytes = async (
  dek: Dek,
  value: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> => {
  const decrypted = await subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(value.subarray(0, IV_BYTES)) },
    dek,
    new Uint8Array(value.subarray(IV_BYTES)),
  );

  return new Uint8Array(decrypted);
};

/**
 * True when `value` has the shape {@link encryptText} writes: the `v1.` prefix,
 * then standard base64 long enough to hold an IV and a GCM tag. It can't tell
 * real ciphertext from a forgery, only plaintext from ciphertext.
 */
export const isCiphertext = (value: string): boolean => {
  return CIPHERTEXT_PATTERN.test(value);
};

/** Returns `"v1." + base64(iv || ciphertext+tag)`. */
export const encryptText = async (
  dek: Dek,
  plaintext: string,
): Promise<string> => {
  const encrypted = await encryptBytes(dek, encoder.encode(plaintext));
  return CIPHERTEXT_PREFIX + toBase64(encrypted);
};

/** A value that isn't ciphertext-shaped throws: there is no plaintext fallback. */
export const decryptText = async (dek: Dek, value: string): Promise<string> => {
  if (!isCiphertext(value)) {
    throw new Error("Value is not ciphertext");
  }

  const bytes = fromBase64(value.slice(CIPHERTEXT_PREFIX.length));
  const decrypted = await decryptBytes(dek, bytes);

  return decoder.decode(decrypted);
};
