import { Capacitor, registerPlugin } from "@capacitor/core";

// The only file that talks to the Android shell (`JournalShellPlugin.java`).
type SaveFileOptions = { filename: string; mimeType: string; base64: string };

type JournalShellPlugin = {
  connectTailscale(): Promise<void>;
  openTailscale(): Promise<void>;
  saveFile(options: SaveFileOptions): Promise<void>;
};

const journalShell = registerPlugin<JournalShellPlugin>("JournalShell");

export const inShell = Capacitor.isNativePlatform();

const toBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const dataUrl = String(reader.result);
      // Not the first comma: a mime type's codecs list can hold one.
      const marker = ";base64,";
      const start = dataUrl.indexOf(marker) + marker.length;
      resolve(dataUrl.slice(start));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

export const connectTailscale = (): Promise<void> => {
  return journalShell.connectTailscale();
};

export const openTailscale = (): Promise<void> => {
  return journalShell.openTailscale();
};

/** Android's "Save as" screen. Resolves too when the user backs out of it. */
export const saveFile = async (filename: string, blob: Blob): Promise<void> => {
  const base64 = await toBase64(blob);

  await journalShell.saveFile({ filename, mimeType: blob.type, base64 });
};
