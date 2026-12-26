 -- File: downgrade.sql
 -- Version: entry-favorite#43a959
 -- Parents: lesson#596983

ALTER TABLE entry
    DROP COLUMN favorite;
