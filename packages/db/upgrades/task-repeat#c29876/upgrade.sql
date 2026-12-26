 -- File: upgrade.sql
 -- Version: task-repeat#c29876
 -- Parents: bucket-list-details#f8ce31

ALTER TABLE task
    ADD COLUMN repeat_every integer
        CONSTRAINT task_repeat_every_range CHECK (repeat_every BETWEEN 1 AND 999),
    ADD COLUMN repeat_unit text
        CONSTRAINT task_repeat_unit_known CHECK (repeat_unit IN ('day', 'week', 'month')),
    ADD COLUMN repeat_on date,
    ADD COLUMN repeat_month_day integer
        CONSTRAINT task_repeat_month_day_range CHECK (repeat_month_day BETWEEN 1 AND 31),
    ADD COLUMN repeated_from uuid
        CONSTRAINT task_repeated_from_unique UNIQUE
        REFERENCES task (id) ON DELETE SET NULL,
    ADD CONSTRAINT task_repeat_every_with_unit
        CHECK ((repeat_every IS NULL) = (repeat_unit IS NULL)),
    ADD CONSTRAINT task_repeat_on_with_repeat
        CHECK (repeat_on IS NULL OR repeat_every IS NOT NULL),
    ADD CONSTRAINT task_repeat_month_day_when_fixed_monthly
        CHECK (
            (repeat_month_day IS NOT NULL) = (
                repeat_unit IS NOT DISTINCT FROM 'month'
                AND repeat_on IS NOT NULL
            )
        );

COMMENT ON COLUMN task.repeat_every IS
    'Repeats every this many repeat_unit, NULL = doesn''t repeat.';
COMMENT ON COLUMN task.repeat_unit IS
    'day, week or month, NULL = doesn''t repeat.';
COMMENT ON COLUMN task.repeat_on IS
    'The fixed date this todo stands for, which planned_date can move from. NULL = the next is counted from the day this is done.';
COMMENT ON COLUMN task.repeat_month_day IS
    'The day of the month a fixed monthly repeat aims for. A shorter month takes its last day.';
COMMENT ON COLUMN task.repeated_from IS
    'The todo whose tick made this one, NULL = none or deleted.';
