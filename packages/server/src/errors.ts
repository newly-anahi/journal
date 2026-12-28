import type { Context, ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";

// Postgres SQLSTATE codes the API maps to a status.
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";
const MALFORMED_VALUE_CODES = new Set(["22P02", "22007", "22008"]);

const PROMPT_ON_OTHER_ENTRY_CONSTRAINT = "recording_prompt_response_fkey";
const ENTRY_DATE_TAKEN_CONSTRAINT = "entry_entry_date_unique";

/** Thrown by a db function when the row it was asked for doesn't exist: a 404. */
export class NotFound extends Error {
  constructor(message = "Not found") {
    super(message);
  }
}

/** Thrown by a db function when the stored row can't take the write: a 400. */
export class BadRequest extends Error {}

/** Thrown by a db function when the write clashes with existing state: a 409. */
export class Conflict extends Error {
  constructor(message = "Already exists") {
    super(message);
  }
}

type PgError = { code: string; constraint?: string };

const isPgError = (error: unknown): error is PgError => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  );
};

const handlePgError = (error: PgError, c: Context): Response | undefined => {
  if (error.code === FOREIGN_KEY_VIOLATION) {
    // A foreign key found no parent row.
    const message =
      error.constraint === PROMPT_ON_OTHER_ENTRY_CONSTRAINT
        ? "No such prompt on this entry"
        : "Not found";
    return c.json({ error: message }, 404);
  }

  if (error.code === UNIQUE_VIOLATION) {
    const message =
      error.constraint === ENTRY_DATE_TAKEN_CONSTRAINT
        ? "An entry already exists for this date"
        : "Already exists";
    return c.json({ error: message }, 409);
  }

  if (MALFORMED_VALUE_CODES.has(error.code)) {
    return c.json({ error: "Invalid value" }, 400);
  }

  return undefined;
};

/** Maps every thrown error to a `{ error: string }` body. Anything unrecognized is a logged 500. */
export const handleError: ErrorHandler = (error, c) => {
  if (error instanceof NotFound) return c.json({ error: error.message }, 404);
  if (error instanceof Conflict) return c.json({ error: error.message }, 409);
  if (error instanceof BadRequest) {
    return c.json({ error: error.message }, 400);
  }

  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status);
  }

  if (isPgError(error)) {
    const response = handlePgError(error, c);
    if (response !== undefined) return response;
  }

  console.error(error);
  return c.json({ error: "Internal error" }, 500);
};

/** The 404 for a path no route matches. */
export const handleNotFound = (c: Context): Response => {
  return c.json({ error: "Not found" }, 404);
};
