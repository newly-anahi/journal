 -- File: upgrade.sql
 -- Version: entry-favorite#43a959
 -- Parents: lesson#596983

ALTER TABLE entry
    ADD COLUMN favorite boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN entry.favorite IS
    'True when the owner marked the day to find it again.';
