// Guards a day's photos: the bytes picked are the ones sent, one that can't
// be shown is refused alone, and a page beside fetches no image.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref, type Ref } from "vue";

import { api, type Photo } from "../api";
import { usePhotos } from "./usePhotos";
import { addUpload } from "./useUploads";

const page = vi.hoisted(() => ({
  arrived: undefined as unknown as Ref<boolean>,
}));

vi.mock("./usePage", () => ({ useArrived: () => page.arrived }));
vi.mock("../api", () => ({
  api: { photo: { list: vi.fn(), image: vi.fn() } },
}));
vi.mock("../download", () => ({ download: vi.fn() }));
vi.mock("../keptUploads", () => ({ uploadWritten: vi.fn() }));
vi.mock("./useEntries", () => ({ useEntries: () => ({}) }));
vi.mock("./useUploads", async () => {
  const { ref, shallowRef } = await import("vue");
  return {
    addUpload: vi.fn(),
    discardUnsent: vi.fn(),
    sendUpload: vi.fn(),
    lastPhoto: shallowRef(),
    unsentUploads: ref([]),
  };
});

const strip = {
  target: "day",
  place: { kind: "day" as const, date: "2026-12-31" },
  locate: async () => ({ entryId: "entry", answerId: undefined }),
};

beforeEach(() => {
  vi.clearAllMocks();
  page.arrived = ref(true);
  vi.mocked(api.photo.list).mockResolvedValue([]);
});
afterEach(() => vi.unstubAllGlobals());

describe("adding photos", () => {
  const close = vi.fn();
  // Shows anything but a "broken" one.
  const decode = async (blob: Blob) => {
    if ((await blob.text()) === "broken") throw new Error("unreadable");
    return { close };
  };
  const picked = (name: string) => new File([name], name);
  const gone = () => Promise.reject(new DOMException("", "NotReadableError"));

  const add = async (files: File[]) => {
    vi.stubGlobal("createImageBitmap", decode);
    const scope = effectScope();
    const photos = scope.run(() => usePhotos(ref(undefined), strip))!;
    await photos.add(files);
    scope.stop();

    const sent = vi.mocked(addUpload).mock.calls.map(([upload]) => upload.blob);
    return { sent, adding: photos.adding.value };
  };

  it("sends a file's bytes whole though it can't be read after", async () => {
    const file = picked("first");

    const { sent } = await add([file]);
    vi.spyOn(file, "arrayBuffer").mockImplementation(gone);

    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toBe(file);
    expect(await sent[0]!.text()).toBe("first");
  });

  it("refuses one it can't read or show, and takes the rest", async () => {
    const unread = picked("unread");
    vi.spyOn(unread, "arrayBuffer").mockImplementation(gone);
    const files = [picked("first"), unread, picked("broken"), picked("last")];

    const { sent, adding } = await add(files);

    const texts = await Promise.all(sent.map((blob) => blob.text()));
    expect(texts).toEqual(["first", "last"]);
    expect(close).toHaveBeenCalledTimes(2);
    expect(adding).toEqual({ done: 4, total: 4, unreadable: 2 });
  });
});

describe("a page beside", () => {
  it("fetches its images only once it arrives", async () => {
    page.arrived.value = false;
    const stored = { id: "photo", entry_id: "entry", created_at: "" } as Photo;
    vi.mocked(api.photo.list).mockResolvedValue([stored]);
    vi.mocked(api.photo.image).mockResolvedValue(new Blob());
    const scope = effectScope();
    const photos = scope.run(() => usePhotos(ref("entry"), strip))!;

    await vi.waitFor(() => expect(photos.items.value).toHaveLength(1));
    await nextTick();
    expect(api.photo.image).not.toHaveBeenCalled();

    page.arrived.value = true;
    await vi.waitFor(() => expect(photos.urls.has("photo")).toBe(true));
    scope.stop();
  });
});
