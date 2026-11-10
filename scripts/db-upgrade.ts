import { parseArgs } from "node:util";

import { closePool, upgrade } from "@journal/db";

const {
  values: { version, allowDowngrade },
} = parseArgs({
  options: {
    version: {
      type: "string",
    },
    allowDowngrade: {
      type: "boolean",
      default: false,
      short: "d",
    },
  },
});

try {
  await upgrade(version, { allowDowngrade });
} finally {
  await closePool();
}
