// Writes ../icons/*.svg from icons.mjs.
import { writeFileSync } from "node:fs";
import { URL } from "node:url";
import { icons } from "./icons.mjs";
import { compile } from "./trace.mjs";
for (const [name, layers] of Object.entries(icons))
  writeFileSync(
    new URL(`../icons/${name}.svg`, import.meta.url),
    (await compile(layers)) + "\n",
  );
