// piqued-migrate creates the new upgrade at the `newUpgrade` path (cwd-relative),
// not under `directory`, which it only reads for the current heads.
// So build the full path under packages/db/upgrades here.
import { execFileSync } from "node:child_process";
import * as path from "node:path";

const [name] = process.argv.slice(2);
if (!name) {
  console.error("Usage: yarn db:new <name>");
  process.exit(1);
}

const upgradesDir = path.join(import.meta.dirname, "../packages/db/upgrades");
const target = path.join(upgradesDir, name);

// piqued-migrate is a packages/db dependency, and a bare execFileSync has no
// node_modules/.bin on PATH. So run it through yarn.
execFileSync(
  "yarn",
  [
    "workspace",
    "@journal/db",
    "exec",
    "piqued-migrate",
    "new",
    upgradesDir,
    target,
  ],
  { stdio: "inherit" },
);
