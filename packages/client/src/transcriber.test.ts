// A wrong mix gives quiet or garbled audio, and only worse text to show for it.
import { describe, expect, it } from "vitest";

import { toMono } from "./transcriber";

describe("toMono", () => {
  it("averages the channels", () => {
    const channels = [
      Float32Array.of(1, 0.5, -1),
      Float32Array.of(0, 0.5, -0.5),
    ];

    const mono = toMono({
      length: 3,
      numberOfChannels: 2,
      getChannelData: (i) => channels[i]!,
    });

    expect([...mono]).toEqual([0.5, 0.5, -0.75]);
  });
});
