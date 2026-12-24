// Runs Whisper for one recording. The model and engine come from our own server only.
import {
  env,
  ModelFileNotFoundError,
  pipeline,
  type ProgressInfo,
} from "@huggingface/transformers";
import engineModuleUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import engineWasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

import { MODEL_ID, MODEL_PATH } from "./speechModel";
import type { TranscriberReply, TranscriberRequest } from "./transcriber";

// The library's defaults load the model from huggingface.co and the engine from cdn.jsdelivr.net.
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = MODEL_PATH;
Object.assign(env.backends.onnx.wasm!, {
  wasmPaths: { mjs: engineModuleUrl, wasm: engineWasmUrl },
  // Without cross-origin isolation the browser allows only one.
  numThreads: 1,
});

// Only what misses the library's own cache gets here.
let downloading = false;
env.fetch = async (input: string | URL, init?: RequestInit) => {
  // The library reads a file twice at once, which the browser's HTTP cache can stall. It would be a second copy too.
  const response = await fetch(input, { ...init, cache: "no-store" });

  // The dev server answers a missing file with index.html.
  const type = response.headers.get("content-type");
  if (type?.startsWith("text/html")) {
    return new Response(null, { status: 404 });
  }

  downloading ||= response.ok;
  return response;
};

const reply = (message: TranscriberReply): void => {
  self.postMessage(message);
};

// Reading from the cache reports progress too.
const reportDownload = (info: ProgressInfo): void => {
  if (info.status !== "progress_total" || !downloading) return;

  reply({ type: "downloading", percent: Math.floor(info.progress) });
};

const transcribeSpeech = async (audio: Float32Array): Promise<string> => {
  const transcriber = await pipeline("automatic-speech-recognition", MODEL_ID, {
    device: "wasm",
    dtype: "q8",
    progress_callback: reportDownload,
  });
  reply({ type: "transcribing" });

  const output = await transcriber(audio, {
    chunk_length_s: 30,
    stride_length_s: 5,
  });
  return output.text;
};

const failureMessage = (error: unknown): string => {
  if (error instanceof ModelFileNotFoundError) {
    return "The speech model isn't on this server";
  }
  const detail = error instanceof Error ? error.message : String(error);
  return `Transcribing failed: ${detail}`;
};

self.onmessage = async (event: MessageEvent<TranscriberRequest>) => {
  try {
    const text = await transcribeSpeech(event.data.audio);
    reply({ type: "done", text });
  } catch (error) {
    reply({ type: "failed", message: failureMessage(error) });
  }
};
