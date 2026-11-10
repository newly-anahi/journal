import { settings } from "@journal/common/node";
import {
  buildColumnOrderCache,
  PiquedUpgradeControl,
  SmartClient,
} from "@piqued/client";
import pg from "pg";

import { fromCivilDate } from "./civil-date.js";
import * as tables from "./postgres.js";

const DATE_TYPE_OID = 1082;

const upgradesDir = new URL("../upgrades", import.meta.url).pathname;

type UpgradeOptions = { allowDowngrade?: boolean };

// pg reads a `date` column in the process's local time and writes a Date
// parameter's local parts. Both are pinned to UTC so a calendar day
// round-trips in any process timezone.
pg.types.setTypeParser(DATE_TYPE_OID, fromCivilDate);
pg.defaults.parseInputDatesAsUTC = true;

const pool = new pg.Pool({
  host: settings.db.host,
  port: settings.db.port,
  user: settings.db.user,
  password: settings.db.password,
  database: settings.db.database,
});

// Memoised so the first query builds it, not the import.
let columnOrderCache: Promise<void> | undefined;

const ensureColumnOrderCache = async (): Promise<void> => {
  columnOrderCache ??= buildColumnOrderCache(tables, pool).catch(
    (error: unknown) => {
      columnOrderCache = undefined;
      throw error;
    },
  );

  await columnOrderCache;
};

export const smartClient = async (): Promise<SmartClient> => {
  await ensureColumnOrderCache();

  const client = await pool.connect();
  return new SmartClient(client);
};

/** Closes every pooled connection, so a script's process can exit. */
export const closePool = async (): Promise<void> => {
  await pool.end();
};

export const upgrade = async (
  version?: string,
  options: UpgradeOptions = {},
) => {
  using client = await smartClient();
  const upgradeControl = await PiquedUpgradeControl.fromDir(upgradesDir);
  await upgradeControl.upgradeToVersion(client, version, {
    preventDowngrade: !options.allowDowngrade,
  });
};
