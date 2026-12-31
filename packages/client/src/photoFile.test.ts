// Guards what a stored photo is taken for: its first bytes alone say it.
import { describe, expect, it } from "vitest";

import {
  imageTypeOf,
  photoBlob,
  photoFilename,
  pickedTimes,
} from "./photoFile";

const bytesOf = (text: string) => {
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
};

// An ISO media file's first box: its size, then its brands.
const box = (major: string, ...others: string[]) => {
  const size = String.fromCharCode(16 + others.length * 4);
  return bytesOf(`\0\0\0${size}ftyp${major}\0\0\0\0${others.join("")}`);
};

describe("imageTypeOf", () => {
  it("knows each kind a picker hands over", () => {
    const kinds = [
      [bytesOf("\xff\xd8\xff\xe0\0\x10JFIF\0"), "image/jpeg"],
      [bytesOf("\xff\xd8\xff\xe1\0\x10Exif\0\0"), "image/jpeg"],
      [bytesOf("\x89PNG\r\n\x1a\n\0\0\0\rIHDR"), "image/png"],
      [bytesOf("GIF89a\x01\0\x01\0"), "image/gif"],
      [bytesOf("RIFF\x24\0\0\0WEBPVP8 "), "image/webp"],
      [bytesOf("BM\x36\0\0\0\0\0"), "image/bmp"],
      [box("avif", "mif1"), "image/avif"],
      [box("mif1", "miaf", "avif"), "image/avif"],
      [box("heic", "mif1"), "image/heic"],
    ] as const;

    kinds.forEach(([bytes, type]) => expect(imageTypeOf(bytes)).toBe(type));
  });

  it("says nothing of one it doesn't know", () => {
    expect(imageTypeOf(bytesOf("RIFF\x24\0\0\0WAVEfmt "))).toBeUndefined();
    expect(imageTypeOf(box("isom", "mp41"))).toBeUndefined();
    expect(imageTypeOf(bytesOf("<svg xmlns="))).toBeUndefined();
    expect(imageTypeOf(new Uint8Array())).toBeUndefined();
    expect(photoBlob(bytesOf("plain")).type).toBe("application/octet-stream");
  });

  it("names a download after its kind", () => {
    expect(photoFilename("day-photo-1", "image/png")).toBe("day-photo-1.png");
    expect(photoFilename("day-photo-1", "image/jpeg")).toBe("day-photo-1.jpg");
    expect(photoFilename("day-photo-1", "application/octet-stream")).toBe(
      "day-photo-1",
    );
  });
});

describe("pickedTimes", () => {
  it("keeps the picker's order, a millisecond apart", () => {
    const from = Date.parse("2026-12-27T10:00:00.999Z");

    expect(pickedTimes(2, from)).toEqual([
      "2026-12-27T10:00:00.999Z",
      "2026-12-27T10:00:01.000Z",
    ]);
  });
});
