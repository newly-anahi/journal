// Browser-safe crypto for the passphrase: one passphrase yields an `authKey`
// the server verifies and a `wrapKey` that never leaves the device, which
// wraps the random data-encryption key (DEK). Uses the global WebCrypto, so
// it runs unchanged in browsers and Node.

const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const BASE64_CHUNK_BYTES = 0x8000;
const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const CIPHERTEXT_PREFIX = "v1.";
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

// ============= Encryption =============

// No AAD, on purpose: `addPromptGroupToEntry` copies `prompt.text` ciphertext
// into `prompt_response.prompt_text` on the server, which only stays valid if
// the ciphertext isn't bound to its row.

/** Encrypts with a fresh random IV: `iv || ciphertext+tag`. */
export const encryptBytes = async (
  dek: Key,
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
  dek: Key,
  value: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> => {
  if (value.length < IV_BYTES + GCM_TAG_BYTES) {
    throw new Error("Ciphertext is too short");
  }

  const decrypted = await subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(value.subarray(0, IV_BYTES)) },
    dek,
    new Uint8Array(value.subarray(IV_BYTES)),
  );

  return new Uint8Array(decrypted);
};

/** True when `value` has the `v1.` prefix {@link encryptText} writes. */
export const isCiphertext = (value: string): boolean => {
  return value.startsWith(CIPHERTEXT_PREFIX);
};

/** Returns `"v1." + base64(iv || ciphertext+tag)`. */
export const encryptText = async (
  dek: Key,
  plaintext: string,
): Promise<string> => {
  const encrypted = await encryptBytes(dek, encoder.encode(plaintext));
  return CIPHERTEXT_PREFIX + toBase64(encrypted);
};

/** A value without the `v1.` prefix throws: there is no plaintext fallback. */
export const decryptText = async (dek: Key, value: string): Promise<string> => {
  if (!isCiphertext(value)) {
    throw new Error("Value is not ciphertext");
  }

  const bytes = fromBase64(value.slice(CIPHERTEXT_PREFIX.length));
  const decrypted = await decryptBytes(dek, bytes);

  return new TextDecoder().decode(decrypted);
};
