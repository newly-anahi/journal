// Guards the E2E contract: a regression here silently stores unreadable
// ciphertext, accepts plaintext as ciphertext, or locks the user out of their
// data after a passphrase typed in a different Unicode form.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Dek,
  type DerivedKeys,
  decryptBytes,
  decryptText,
  deriveKeys,
  encryptBytes,
  encryptText,
  fromBase64,
  generateDek,
  generateSalt,
  isCiphertext,
  toBase64,
  unwrapDek,
  wrapDek,
} from "./crypto";

const PASSPHRASE = "correct horse battery staple";
const ONE_MB = 1024 * 1024;

let dek: Dek;
let keys: DerivedKeys;
let salt: string;

beforeAll(async () => {
  dek = await generateDek();
  salt = generateSalt();
  keys = await deriveKeys(PASSPHRASE, salt);
});

describe("text round-trip", () => {
  it.each([
    ["empty", ""],
    ["emoji and multibyte", "héllo 日本語 👩🏽‍💻🎉"],
    ["long", "lorem ipsum ".repeat(50_000)],
  ])("%s", async (_name, text) => {
    const encrypted = await encryptText(dek, text);

    expect(await decryptText(dek, encrypted)).toBe(text);
  });

  it("a fresh IV makes the same plaintext encrypt differently", async () => {
    const first = await encryptText(dek, "same");
    const second = await encryptText(dek, "same");

    expect(first).not.toBe(second);
  });
});

describe("bytes round-trip", () => {
  it("1 MB survives, exercising chunked base64", async () => {
    const bytes = new Uint8Array(ONE_MB);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = i % 251;
    }

    const encrypted = await encryptBytes(dek, bytes);
    const decrypted = await decryptBytes(dek, encrypted);
    const viaBase64 = fromBase64(toBase64(encrypted));

    expect(Buffer.from(decrypted).equals(Buffer.from(bytes))).toBe(true);
    expect(Buffer.from(viaBase64).equals(Buffer.from(encrypted))).toBe(true);
  });
});

describe("tampering and wrong keys", () => {
  it("a wrong DEK can't decrypt", async () => {
    const encrypted = await encryptText(dek, "secret");
    const otherDek = await generateDek();

    await expect(decryptText(otherDek, encrypted)).rejects.toThrow();
  });

  it("a flipped byte can't decrypt", async () => {
    const encrypted = await encryptBytes(
      dek,
      new TextEncoder().encode("secret"),
    );
    const last = encrypted.length - 1;
    encrypted[last] = (encrypted.at(last) ?? 0) ^ 1;

    await expect(decryptBytes(dek, encrypted)).rejects.toThrow();
  });

  it("a wrong wrapKey can't unwrap the DEK", async () => {
    const wrapped = await wrapDek(dek, keys.wrapKey);
    const other = await deriveKeys("a different passphrase", salt);

    await expect(unwrapDek(wrapped, other.wrapKey)).rejects.toThrow();
  });

  it("the right wrapKey unwraps a DEK that decrypts the old data", async () => {
    const encrypted = await encryptText(dek, "secret");
    const wrapped = await wrapDek(dek, keys.wrapKey);
    const unwrapped = await unwrapDek(wrapped, keys.wrapKey);

    expect(await decryptText(unwrapped, encrypted)).toBe("secret");
  });
});

describe("deriveKeys", () => {
  it("is deterministic for the same passphrase and salt", async () => {
    const again = await deriveKeys(PASSPHRASE, salt);

    expect(again.authKey).toBe(keys.authKey);

    // wrapKey is non-extractable: equal keys unwrap each other's DEKs.
    const wrapped = await wrapDek(dek, keys.wrapKey);
    await expect(unwrapDek(wrapped, again.wrapKey)).resolves.toBeDefined();
  });

  it("derives the same keys for NFC and NFD forms of a passphrase", async () => {
    const nfc = "café";
    const nfd = "café";
    expect(nfc).not.toBe(nfd);

    const fromNfc = await deriveKeys(nfc, salt);
    const fromNfd = await deriveKeys(nfd, salt);

    expect(fromNfd.authKey).toBe(fromNfc.authKey);
  });

  it("a different salt gives a different authKey", async () => {
    const other = await deriveKeys(PASSPHRASE, generateSalt());

    expect(other.authKey).not.toBe(keys.authKey);
  });
});

describe("isCiphertext", () => {
  // 28 bytes (IV + tag) is 38 unpadded base64 chars.
  const body = "A".repeat(38);

  it("accepts the shortest real output", async () => {
    expect(isCiphertext(await encryptText(dek, ""))).toBe(true);
  });

  it.each([
    ["plaintext", "hello"],
    ["prefix with a short body", `v1.${"A".repeat(37)}`],
    ["a text starting with the prefix", "v1.hello"],
    ["another version prefix", `v2.${body}`],
    ["URL-safe base64 chars", `v1.${"A".repeat(37)}-`],
    ["URL-safe base64 underscore", `v1.${"A".repeat(37)}_`],
    ["three padding signs", `v1.${body}===`],
    ["trailing newline", `v1.${body}\n`],
  ])("rejects %s", (_name, value) => {
    expect(isCiphertext(value)).toBe(false);
  });
});

describe("SQL CHECK matches isCiphertext", () => {
  // The migration's pattern is a Postgres ARE; for this literal subset it
  // reads the same as a JS RegExp.
  const sqlPattern = (): RegExp => {
    const upgrades = join(import.meta.dirname, "../../db/upgrades");
    const dir = readdirSync(upgrades).find((name) => {
      return name.startsWith("review-db#");
    });
    const sql = readFileSync(join(upgrades, dir ?? "", "upgrade.sql"), "utf8");
    const found = sql.match(/entry_name_ciphertext CHECK \(name ~ '([^']+)'/);

    return new RegExp(found?.at(1) ?? "no match");
  };

  it("agrees with isCiphertext on every shape around the boundary", async () => {
    const regex = sqlPattern();
    const real = await encryptText(dek, "x");
    const samples = [
      await encryptText(dek, ""),
      real,
      "",
      "hello",
      "v1.hello",
      `v1.${"A".repeat(37)}`,
      `v1.${"A".repeat(38)}`,
      `v1.${"A".repeat(38)}=`,
      `v1.${"A".repeat(38)}==`,
      `v1.${"A".repeat(38)}===`,
      `v1.${"A".repeat(37)}-`,
      `v1.${"A".repeat(37)}_`,
      `v2.${"A".repeat(38)}`,
      `V1.${"A".repeat(38)}`,
      `v1x${"A".repeat(38)}`,
      ` v1.${"A".repeat(38)}`,
    ];

    for (const sample of samples) {
      expect(regex.test(sample), sample).toBe(isCiphertext(sample));
    }
  });
});
