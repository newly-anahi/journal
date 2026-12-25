 -- File: downgrade.sql
 -- Version: task-details#6c7714
 -- Parents: prompt-response-group#729383

ALTER TABLE task
    DROP COLUMN description,
    DROP COLUMN location;
