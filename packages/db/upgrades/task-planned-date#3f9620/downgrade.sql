 -- File: downgrade.sql
 -- Version: task-planned-date#3f9620
 -- Parents: habit#4aea1d

ALTER TABLE task DROP COLUMN planned_date;
