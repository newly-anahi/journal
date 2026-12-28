// Runs piqued's codegen, then retypes its `Date` columns as luxon `DateTime`.
// piqued emits `"created_at": Date` in each row type and `["created_at", Date]`
// in each runtime spec. The spec's `Date` constructor is piqued's tag for "a
// date column", so it stays; the patched parser (.yarn/patches) returns a
// DateTime for it, so only the row types change. A `date[]` column comes as
// `Date[]` and an array spec holding the same tag.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const POSTGRES_FILE = new URL(
  "../packages/db/src/postgres.ts",
  import.meta.url,
);
const DATE_TYPE_LINE = /^(\s*"[^"]+": )Date(\[\])?( \| null)?;$/gm;
const DATE_SPEC_LINE =
  /^\s*\["[^"]+", (?:Date|\{ "kind": "array", "spec": Date \})\],$/gm;
const DATE_WORD = /\bDate\b/g;
const IMPORT_LINE = 'import type { DateTime } from "luxon";\n\n';
const FIRST_NAMESPACE = "export namespace ";

const retypeDates = (generated: string): string => {
  const typeLineCount = generated.match(DATE_TYPE_LINE)?.length ?? 0;
  const specLineCount = generated.match(DATE_SPEC_LINE)?.length ?? 0;

  // piqued's output format changed, or the schema has no date columns left
  if (typeLineCount === 0 || typeLineCount !== specLineCount) {
    throw new Error(
      `Expected as many \`: Date;\` type lines as \`, Date],\` spec lines, found ${typeLineCount} and ${specLineCount}. Did piqued's output format change?`,
    );
  }

  const retyped = generated.replace(DATE_TYPE_LINE, "$1DateTime$2$3;");

  const leftover = retyped.replace(DATE_SPEC_LINE, "").match(DATE_WORD);
  if (leftover) {
    throw new Error(
      `${leftover.length} \`Date\` mention(s) in postgres.ts are neither a row type nor a spec line. Teach scripts/db-codegen.ts about them.`,
    );
  }

  const namespaceIndex = retyped.indexOf(FIRST_NAMESPACE);
  if (namespaceIndex === -1) {
    throw new Error(
      "No `export namespace` in postgres.ts, nowhere to put the DateTime import.",
    );
  }

  return (
    retyped.slice(0, namespaceIndex) +
    IMPORT_LINE +
    retyped.slice(namespaceIndex)
  );
};

console.log("> piqued --config piqued.toml");
execFileSync("piqued", ["--config", "piqued.toml"], { stdio: "inherit" });

writeFileSync(POSTGRES_FILE, retypeDates(readFileSync(POSTGRES_FILE, "utf8")));
console.log("Retyped postgres.ts dates as luxon DateTime.");
