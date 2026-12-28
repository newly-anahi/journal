 -- File: downgrade.sql
 -- Version: event-details#e6e593
 -- Parents: event#523671

-- A habit's event stays an event with that name: which habit it was for is gone.
-- Its end and silence from a stopped habit stay too.
-- No row is deleted to fit, and none loses what the old tables can't hold.
DO $$
DECLARE
    held text;
BEGIN
    SELECT
        concat_ws(
            ', ',
            CASE WHEN EXISTS (SELECT 1 FROM event WHERE description IS NOT NULL)
                THEN 'an event with a description' END,
            CASE WHEN EXISTS (SELECT 1 FROM event WHERE location IS NOT NULL)
                THEN 'an event with a location' END,
            CASE WHEN EXISTS (SELECT 1 FROM event WHERE repeat_unit <> 'week' OR repeat_every <> 1)
                THEN 'an event repeating other than every week' END,
            CASE WHEN EXISTS (SELECT 1 FROM event WHERE cardinality(skipped_dates) > 0)
                THEN 'an event with skipped days' END,
            CASE WHEN EXISTS (SELECT 1 FROM event WHERE notify_minutes > 0)
                THEN 'an event ringing before its start' END,
            CASE WHEN EXISTS (SELECT 1 FROM task WHERE notify_minutes > 0)
                THEN 'a todo ringing before its time' END
        )
    INTO held;

    IF held <> '' THEN
        RAISE EXCEPTION 'Cannot downgrade, the old tables can''t hold: %. Change or delete those first.', held;
    END IF;
END $$;

ALTER TABLE task
    ADD COLUMN notifies boolean;

UPDATE task
SET
    notifies = notify_minutes IS NOT NULL
WHERE time IS NOT NULL;

ALTER TABLE task
    DROP CONSTRAINT task_notify_minutes_needs_time,
    DROP CONSTRAINT task_timing_together,
    DROP COLUMN notify_minutes,
    ADD CONSTRAINT task_timing_together
        CHECK (num_nulls(time, minutes, notifies) IN (0, 3));

ALTER TABLE event
    ADD COLUMN notifies boolean,
    ADD COLUMN habit_id uuid REFERENCES habit (id) ON DELETE CASCADE;

UPDATE event
SET
    notifies = notify_minutes IS NOT NULL;

ALTER TABLE event
    DROP CONSTRAINT event_skipped_dates_only_repeating,
    DROP CONSTRAINT event_skipped_dates_none_twice,
    DROP CONSTRAINT event_until_date_only_repeating,
    DROP CONSTRAINT event_end_date_only_all_day_once,
    DROP CONSTRAINT event_all_day_never_rings,
    DROP CONSTRAINT event_days_with_week_unit,
    DROP CONSTRAINT event_repeat_every_with_unit,
    DROP COLUMN notify_minutes,
    DROP COLUMN skipped_dates,
    DROP COLUMN repeat_unit,
    DROP COLUMN repeat_every,
    DROP COLUMN location,
    DROP COLUMN description,
    ALTER COLUMN name DROP NOT NULL,
    ALTER COLUMN notifies SET NOT NULL,
    ADD CONSTRAINT event_name_or_habit
        CHECK ((name IS NULL) = (habit_id IS NOT NULL)),
    ADD CONSTRAINT event_all_day_never_rings
        CHECK (time IS NOT NULL OR NOT notifies),
    ADD CONSTRAINT event_end_date_only_all_day_once
        CHECK (end_date IS NULL OR (time IS NULL AND days IS NULL)),
    ADD CONSTRAINT event_until_date_only_weekly
        CHECK (until_date IS NULL OR days IS NOT NULL);

CREATE INDEX event_habit_id_idx
    ON event (habit_id);

DROP FUNCTION event_dates_none_twice(date[]);

COMMENT ON TABLE event IS
    'When one thing happens, once or weekly. The phone schedules its ring itself: the server never rings.';
COMMENT ON COLUMN event.name IS
    'Client-side ciphertext, never readable by the server. NULL = a habit''s event, shown by the habit''s name.';
COMMENT ON COLUMN event.habit_id IS
    'The habit it''s for, NULL = none.';
COMMENT ON COLUMN event.start_date IS
    'The day it starts, by the phone''s calendar. A weekly one falls on its days from here on.';
COMMENT ON COLUMN event.days IS
    'ISO weekdays it repeats on, 1 Monday to 7 Sunday, NULL = once.';
COMMENT ON COLUMN event.until_date IS
    'The last day a weekly one can fall on, NULL = no end, or not weekly.';
COMMENT ON COLUMN task.notifies IS
    'Whether the phone rings at time, NULL = no time.';
