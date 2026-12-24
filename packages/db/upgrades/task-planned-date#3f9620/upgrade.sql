 -- File: upgrade.sql
 -- Version: task-planned-date#3f9620
 -- Parents: habit#4aea1d

ALTER TABLE task ADD COLUMN planned_date date;

COMMENT ON COLUMN task.planned_date IS
    'NULL = any time, else the day picked for it -- a calendar date, not an instant.';
