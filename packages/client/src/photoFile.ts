// A picked photo's time, whether this device reads it, and what kind it is.

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/bmp": "bmp",
  "image/avif": "avif",
  "image/heic": "heic",
};

// The brands an ISO media file names, by the image they mean.
const AVIF_BRANDS = ["avif", "avis"];
const HEIC_BRANDS = ["heic", "heix", "heif", "mif1", "msf1"];

/** A time per picked photo, a millisecond apart, so they keep their order. */
export const pickedTimes = (count: number, fromMs: number): string[] => {
  return Array.from({ length: count }, (_, i) =>
    new Date(fromMs + i).toISOString(),
  );
};

const textAt = (bytes: Uint8Array, from: number, to: number): string => {
  return String.fromCharCode(...bytes.subarray(from, to));
};

// AVIF and HEIC share a container: its first box lists their brands.
const boxTypeOf = (bytes: Uint8Array): string | undefined => {
  if (textAt(bytes, 4, 8) !== "ftyp") return undefined;

  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const end = Math.min(view.getUint32(0), bytes.length);
  const brands = [textAt(bytes, 8, 12)];
  // A version number stands between the first brand and the rest.
  for (let at = 16; at + 4 <= end; at += 4) {
    brands.push(textAt(bytes, at, at + 4));
  }

  // First: an AVIF can name "mif1" too.
  if (brands.some((brand) => AVIF_BRANDS.includes(brand))) return "image/avif";
  if (brands.some((brand) => HEIC_BRANDS.includes(brand))) return "image/heic";
  return undefined;
};

/** The image type the first bytes say, or undefined for one not known. */
export const imageTypeOf = (bytes: Uint8Array): string | undefined => {
  const head = textAt(bytes, 0, 12);

  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) {
    return "image/gif";
  }
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") return "image/webp";
  if (head.startsWith("BM")) return "image/bmp";
  return boxTypeOf(bytes);
};

/** A stored photo's bytes as an image of the type they say. */
export const photoBlob = (bytes: Uint8Array<ArrayBuffer>): Blob => {
  const type = imageTypeOf(bytes) ?? "application/octet-stream";

  return new Blob([bytes], { type });
};

/**
 * A picked file's bytes, read once into a blob of our own. Rejects when they
 * can't be read, or this device can't show them.
 */
export const readPhoto = async (file: Blob): Promise<Blob> => {
  const photo = photoBlob(new Uint8Array(await file.arrayBuffer()));

  // Decoded to check it, the picture dropped.
  const bitmap = await createImageBitmap(photo);
  bitmap.close();

  return photo;
};

/** `name` with the extension of `type`, as it is for one not known. */
export const photoFilename = (name: string, type: string): string => {
  const extension = EXTENSIONS[type];

  return extension === undefined ? name : `${name}.${extension}`;
};
