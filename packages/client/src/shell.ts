import { Capacitor, registerPlugin } from "@capacitor/core";

// The only file that talks to the Android shell (`JournalShellPlugin.java`).
type JournalShellPlugin = {
  connectTailscale(): Promise<void>;
  openTailscale(): Promise<void>;
};

const journalShell = registerPlugin<JournalShellPlugin>("JournalShell");

export const inShell = Capacitor.isNativePlatform();

export const connectTailscale = (): Promise<void> => {
  return journalShell.connectTailscale();
};

export const openTailscale = (): Promise<void> => {
  return journalShell.openTailscale();
};
