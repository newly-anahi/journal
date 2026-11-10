import { zValidator } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import { DateTime } from "luxon";
import { z } from "zod";

/** The `:id` of every route that has one. */
export const idParamSchema = z.object({ id: z.uuid() });

// Postgres has no year 0, and `z.iso.date()` accepts 0000-01-01.
/** A civil day as `YYYY-MM-DD`. */
export const calendarDate = z.iso
  .date()
  .refine((date) => !date.startsWith("0000-"), "Year must be 1 or later");

/** A civil day is UTC midnight everywhere in the server. */
export const calendarDateToDateTime = (date: string): DateTime => {
  return DateTime.fromISO(date, { zone: "utc" });
};

const formatIssues = (error: z.core.$ZodError): string => {
  const issues = error.issues.map((issue) => {
    const path = issue.path.join(".");
    return path === "" ? issue.message : `${path}: ${issue.message}`;
  });

  return issues.join("; ");
};

/** `zValidator` whose failure is a 400 `{ error }`, like every other error body. */
export const validate = <
  Schema extends z.ZodType,
  Target extends keyof ValidationTargets,
>(
  target: Target,
  schema: Schema,
) => {
  return zValidator(target, schema, (result, c) => {
    if (!result.success)
      return c.json({ error: formatIssues(result.error) }, 400);
  });
};
