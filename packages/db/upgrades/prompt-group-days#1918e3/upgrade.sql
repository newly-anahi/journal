 -- File: upgrade.sql
 -- Version: prompt-group-days#1918e3
 -- Parents: drop-bucket-list-tags#bb8d5f

ALTER TABLE prompt_group
    ADD COLUMN days integer[] NOT NULL DEFAULT '{}'
        CONSTRAINT prompt_group_days_weekdays CHECK (
            days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]
            AND array_position(days, NULL) IS NULL
        );

COMMENT ON COLUMN prompt_group.days IS
    'ISO weekdays the set shows on, 1 Monday to 7 Sunday. Empty = only when asked for.';
