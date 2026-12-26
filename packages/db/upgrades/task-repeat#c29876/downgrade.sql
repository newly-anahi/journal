 -- File: downgrade.sql
 -- Version: task-repeat#c29876
 -- Parents: bucket-list-details#f8ce31

ALTER TABLE task
    DROP COLUMN repeat_every,
    DROP COLUMN repeat_unit,
    DROP COLUMN repeat_on,
    DROP COLUMN repeat_month_day,
    DROP COLUMN repeated_from;
