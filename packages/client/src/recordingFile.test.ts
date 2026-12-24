// A downloaded voice note is named by the viewer's own day and time, so several
// notes a day don't collide, with an extension players recognise.
import { afterEach, describe, expect, it } from "vitest";
import { recordingFilename } from "./recordingFile";

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe("recordingFilename", () => {
  it("uses the viewer's local date and time", () => {
    process.env.TZ = "America/Los_Angeles";

    const name = recordingFilename({
      created_at: "2026-07-20T03:05:00.000Z",
      mime_type: "audio/webm",
    });

    expect(name).toBe("2026-07-19-voice-note-2005.webm");
  });

  it.each([
    ["audio/webm;codecs=opus", "webm"],
    ["audio/mp4", "m4a"],
    ["audio/ogg;codecs=opus", "ogg"],
    ["audio/wav", "audio"],
  ])("gives %s the extension %s", (mimeType, extension) => {
    const name = recordingFilename({
      created_at: "2026-07-19T15:05:00.000Z",
      mime_type: mimeType,
    });

    expect(name.split(".").at(-1)).toBe(extension);
  });
});
