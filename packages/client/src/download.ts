import { inShell, saveFile } from "./shell";

// Safari can cancel a download whose object URL is revoked right after the click.
const REVOKE_URL_DELAY_MS = 60_000;

/** Saves a file to the device: a browser download, or "Save as" in the Android app. */
export const download = async (filename: string, blob: Blob): Promise<void> => {
  // The app's WebView ignores a download link.
  if (inShell) {
    await saveFile(filename, blob);
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), REVOKE_URL_DELAY_MS);
};
