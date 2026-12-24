// Downloads the speech model into the client's public folder, so our own server serves it.
// A file already there with the right checksum is kept.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import * as path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import {
  MODEL_ID,
  MODEL_PATH,
  MODEL_REVISION,
} from "../packages/client/src/speechModel.js";

const SOURCE = `https://huggingface.co/onnx-community/${MODEL_ID}/resolve/${MODEL_REVISION}/`;
const TARGET_DIR = path.join(
  import.meta.dirname,
  "../packages/client/public",
  MODEL_PATH,
  MODEL_ID,
);
const SHA256_BY_FILE = {
  "config.json":
    "c8a0de5ed8a083565a4319db29d0c210fda35b4d6076c2d711cae53ae00f3cb1",
  "generation_config.json":
    "3479b1f44a07e41db799e22599222fee5816738036def94a39841cb9cdbb4120",
  "preprocessor_config.json":
    "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
  "tokenizer.json":
    "5eb60cec1e77aeeb6869a2bb5a8e01a84c3fe5d072d75369343021fe6f5310d0",
  "tokenizer_config.json":
    "93879c3dccdd4b976f709acd85b44778873f30c275e67026f30ca1e4c975230c",
  "onnx/decoder_model_merged_quantized.onnx":
    "dd4761a3f7add26afda3512abff4706920404c2517e85a9f2ff090b0c0987909",
  "onnx/encoder_model_quantized.onnx":
    "6e8001198c490bbae018c0044f630c2915efb826bad957006ce36152d0ab2a10",
};

const sha256Of = async (file: string): Promise<string> => {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);

  return hash.digest("hex");
};

const hasChecksum = async (file: string, sha256: string): Promise<boolean> => {
  try {
    return (await sha256Of(file)) === sha256;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
};

const fetchFile = async (name: string, sha256: string): Promise<void> => {
  const target = path.join(TARGET_DIR, name);
  if (await hasChecksum(target, sha256)) {
    console.log(`have     ${name}`);
    return;
  }

  console.log(`fetching ${name}`);
  const response = await fetch(new URL(name, SOURCE));
  if (!response.ok || response.body === null) {
    throw new Error(`${name}: ${response.status} ${response.statusText}`);
  }

  // Renamed only once it checks out, so a half-downloaded file never looks finished.
  const temporary = `${target}.download`;
  await mkdir(path.dirname(target), { recursive: true });
  await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary));

  const actual = await sha256Of(temporary);
  if (actual !== sha256) {
    await rm(temporary);
    throw new Error(`${name}: expected sha256 ${sha256}, got ${actual}`);
  }
  await rename(temporary, target);
};

for (const [name, sha256] of Object.entries(SHA256_BY_FILE)) {
  await fetchFile(name, sha256);
}
