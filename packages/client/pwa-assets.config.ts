import { defineConfig } from "@vite-pwa/assets-generator/config";

// The SVG's background is full-bleed and its mark sits inside the maskable
// safe zone, so every size renders it as is, with no extra padding.
const SOURCE = "public/icon.svg";

export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    transparent: {
      sizes: [192, 512],
      favicons: [],
      padding: 0,
    },
    maskable: {
      sizes: [512],
      padding: 0,
    },
    apple: {
      sizes: [180],
      padding: 0,
    },
  },
  images: [SOURCE],
});
