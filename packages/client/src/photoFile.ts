// A picked photo made into the copy the journal keeps, and its picked time.

const MAX_SIDE = 2048;
const JPEG_QUALITY = 0.85;

/** The size with the long side at most 2048, never larger than given. */
export const scaledSize = (width: number, height: number) => {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const scaled = (side: number) => Math.max(1, Math.round(side * scale));

  return { width: scaled(width), height: scaled(height) };
};

/** A time per picked photo, a millisecond apart, so they keep their order. */
export const pickedTimes = (count: number, fromMs: number): string[] => {
  return Array.from({ length: count }, (_, i) =>
    new Date(fromMs + i).toISOString(),
  );
};

const toJpeg = (canvas: HTMLCanvasElement): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const done = (blob: Blob | null) => {
      if (blob) resolve(blob);
      else reject(new Error("Couldn't redraw the photo"));
    };
    canvas.toBlob(done, "image/jpeg", JPEG_QUALITY);
  });
};

/** A JPEG copy, upright, without the place or camera data. Rejects when unreadable. */
export const shrinkPhoto = async (file: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });

  try {
    const { width, height } = scaledSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);

    return await toJpeg(canvas);
  } finally {
    bitmap.close();
  }
};
