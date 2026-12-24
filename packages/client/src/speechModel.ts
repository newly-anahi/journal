// The on-device speech model: scripts/fetch-model.ts downloads it, the transcriber worker loads it.
export const MODEL_ID = "whisper-base.en";
export const MODEL_REVISION = "51eefc0af78b103839eda9e7e4f4186acc6517fe";

/** Where it is served from. The revision is in the path, so a new model never comes from an old cache. */
export const MODEL_PATH = `/models/${MODEL_REVISION}/`;
