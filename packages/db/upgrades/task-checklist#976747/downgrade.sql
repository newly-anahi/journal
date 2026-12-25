 -- File: downgrade.sql
 -- Version: task-checklist#976747
 -- Parents: task-details#6c7714

ALTER TABLE task
    DROP COLUMN checklist;
