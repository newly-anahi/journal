// Speech to text on this device: decodes the audio here, runs the model in a worker.
const SAMPLE_RATE = 16_000;
const STOPPED_MESSAGE =
  "Transcribing stopped. The device may be out of memory: close other apps, reload, and try again";

export type TranscriberRequest = { audio: Float32Array };

export type TranscriberReply =
  | { type: "downloading"; percent: number }
  | { type: "transcribing" }
  | { type: "done"; text: string }
  | { type: "failed"; message: string };

export type TranscribeOptions = {
  /** Percent of the speech model downloaded, then null once it's transcribing. */
  onProgress?: (percent: number | null) => void;
  signal?: AbortSignal;
};

type DecodedAudio = Pick<
  AudioBuffer,
  "length" | "numberOfChannels" | "getChannelData"
>;

/** The channels averaged into one. */
export const toMono = (audio: DecodedAudio): Float32Array => {
  const mono = new Float32Array(audio.length);

  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const samples = audio.getChannelData(channel);
    samples.forEach((sample, i) => {
      mono[i]! += sample / audio.numberOfChannels;
    });
  }
  return mono;
};

// Decoding resamples to the context's rate. Workers have no audio context, so it happens here.
const decodeSpeech = async (blob: Blob): Promise<Float32Array> => {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());

  return toMono(audio);
};

const runWorker = (
  audio: Float32Array,
  options: TranscribeOptions,
): Promise<string> => {
  const { onProgress, signal } = options;
  signal?.throwIfAborted();

  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./transcriber.worker.ts", import.meta.url),
      { type: "module" },
    );

    // A new worker every time: the engine holds around 1 GB, and only ending the worker gives it back.
    const close = () => {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      close();
      reject(signal?.reason);
    };
    const fail = (message: string) => {
      close();
      reject(new Error(message));
    };

    signal?.addEventListener("abort", abort);
    // A worker that dies sends no reply.
    worker.onerror = () => fail(STOPPED_MESSAGE);
    worker.onmessageerror = () => fail(STOPPED_MESSAGE);
    worker.onmessage = (event: MessageEvent<TranscriberReply>) => {
      const reply = event.data;

      switch (reply.type) {
        case "downloading":
          onProgress?.(reply.percent);
          break;
        case "transcribing":
          onProgress?.(null);
          break;
        case "done":
          close();
          resolve(reply.text);
          break;
        case "failed":
          fail(reply.message);
          break;
      }
    };

    const request: TranscriberRequest = { audio };
    worker.postMessage(request, [audio.buffer]);
  });
};

/** The English speech in `blob` as text. Nothing leaves the device; an abort rejects. */
export const transcribe = async (
  blob: Blob,
  options: TranscribeOptions = {},
): Promise<string> => {
  const audio = await decodeSpeech(blob);

  return runWorker(audio, options);
};
