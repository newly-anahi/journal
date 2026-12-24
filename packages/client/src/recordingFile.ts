import type { Recording } from "./api";
import { formatVoiceNoteName } from "./dates";

const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
};

type NamedRecording = Pick<Recording, "created_at" | "mime_type">;

export const recordingFilename = (recording: NamedRecording): string => {
  // Drops a ";codecs=..." parameter.
  const [type = ""] = recording.mime_type.split(";");
  const extension = EXTENSIONS[type] ?? "audio";

  return `${formatVoiceNoteName(recording.created_at)}.${extension}`;
};
