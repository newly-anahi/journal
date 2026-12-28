 -- File: upgrade.sql
 -- Version: event-details#e6e593
 -- Parents: event#523671

-- A CHECK takes no subquery. A NULL among them fails it too.
CREATE FUNCTION event_dates_none_twice(dates date[])
    RETURNS boolean
    LANGUAGE sql
    IMMUTABLE
    RETURN (
        SELECT
            count(*) = count(DISTINCT skipped)
        FROM unnest(dates) AS skipped
    );

ALTER TABLE event
    ADD COLUMN description text
        CONSTRAINT event_description_ciphertext CHECK (description IS NULL OR description ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    ADD COLUMN location text
        CONSTRAINT event_location_ciphertext CHECK (location IS NULL OR location ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    ADD COLUMN repeat_every integer
        CONSTRAINT event_repeat_every_range CHECK (repeat_every BETWEEN 1 AND 999),
    ADD COLUMN repeat_unit text
        CONSTRAINT event_repeat_unit_known CHECK (repeat_unit IN ('day', 'week', 'month', 'year')),
    ADD COLUMN skipped_dates date[] NOT NULL DEFAULT '{}',
    ADD COLUMN notify_minutes integer
        CONSTRAINT event_notify_minutes_within_day CHECK (notify_minutes BETWEEN 0 AND 1440);

UPDATE event
SET
    repeat_every = 1,
    repeat_unit = 'week'
WHERE days IS NOT NULL;

UPDATE event
SET
    notify_minutes = 0
WHERE notifies;

-- Dropped first: the rows below have both a name and a habit for a moment.
ALTER TABLE event
    DROP CONSTRAINT event_name_or_habit;

-- A habit's event becomes an event of its own, under the habit's name.
UPDATE event
SET
    name = habit.text
FROM habit
WHERE habit.id = event.habit_id;

-- A stopped habit's never rings again.
UPDATE event
SET
    notify_minutes = NULL
FROM habit
WHERE habit.id = event.habit_id
    AND NOT habit.active;

-- Its weekly ones end yesterday, never before they start or past their end.
UPDATE event
SET
    until_date = LEAST(event.until_date, GREATEST(CURRENT_DATE - 1, event.start_date))
FROM habit
WHERE habit.id = event.habit_id
    AND NOT habit.active
    AND event.repeat_unit IS NOT NULL;

ALTER TABLE event
    DROP CONSTRAINT event_all_day_never_rings,
    DROP CONSTRAINT event_end_date_only_all_day_once,
    DROP CONSTRAINT event_until_date_only_weekly,
    DROP COLUMN habit_id,
    DROP COLUMN notifies,
    ALTER COLUMN name SET NOT NULL,
    ADD CONSTRAINT event_repeat_every_with_unit
        CHECK ((repeat_every IS NULL) = (repeat_unit IS NULL)),
    ADD CONSTRAINT event_days_with_week_unit
        CHECK ((days IS NOT NULL) = (repeat_unit IS NOT DISTINCT FROM 'week')),
    ADD CONSTRAINT event_all_day_never_rings
        CHECK (time IS NOT NULL OR notify_minutes IS NULL),
    ADD CONSTRAINT event_end_date_only_all_day_once
        CHECK (end_date IS NULL OR (time IS NULL AND repeat_unit IS NULL)),
    ADD CONSTRAINT event_until_date_only_repeating
        CHECK (until_date IS NULL OR repeat_unit IS NOT NULL),
    ADD CONSTRAINT event_skipped_dates_none_twice
        CHECK (event_dates_none_twice(skipped_dates)),
    ADD CONSTRAINT event_skipped_dates_only_repeating
        CHECK (cardinality(skipped_dates) = 0 OR repeat_unit IS NOT NULL);

ALTER TABLE task
    ADD COLUMN notify_minutes integer
        CONSTRAINT task_notify_minutes_within_day CHECK (notify_minutes BETWEEN 0 AND 1440);

UPDATE task
SET
    notify_minutes = 0
WHERE notifies;

ALTER TABLE task
    DROP CONSTRAINT task_timing_together,
    DROP COLUMN notifies,
    ADD CONSTRAINT task_timing_together
        CHECK ((time IS NULL) = (minutes IS NULL)),
    ADD CONSTRAINT task_notify_minutes_needs_time
        CHECK (notify_minutes IS NULL OR time IS NOT NULL);

COMMENT ON TABLE event IS
    'When one thing happens, once or repeating. The phone schedules its ring itself: the server never rings.';
COMMENT ON COLUMN event.name IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN event.description IS
    'More about the event, NULL = none. Client-side ciphertext.';
COMMENT ON COLUMN event.location IS
    'Where it happens: an address, a place name or a maps link, NULL = none. Client-side ciphertext.';
COMMENT ON COLUMN event.start_date IS
    'The day it starts, by the phone''s calendar. A repeating one is counted from this day.';
COMMENT ON COLUMN event.days IS
    'ISO weekdays a weekly one falls on, 1 Monday to 7 Sunday, NULL = not weekly.';
COMMENT ON COLUMN event.repeat_every IS
    'How many of repeat_unit from one to the next, NULL = once. Weeks start on Sunday.';
COMMENT ON COLUMN event.repeat_unit IS
    'day, week, month or year, NULL = once. A month lacking the day of start_date takes its last day.';
COMMENT ON COLUMN event.until_date IS
    'The last day a repeating one can fall on, NULL = no end, or once.';
COMMENT ON COLUMN event.skipped_dates IS
    'Days a repeating one is left out of, empty = none.';
COMMENT ON COLUMN event.notify_minutes IS
    'Minutes before the start that the phone rings, NULL = never.';
COMMENT ON COLUMN task.notify_minutes IS
    'Minutes before time that the phone rings, NULL = never, or no time.';
