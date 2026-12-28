 -- File: upgrade.sql
 -- Version: event#523671
 -- Parents: block#4afb56

-- Renamed, not copied: rows, numbers and the sequence's place stay.
ALTER TABLE block
    RENAME TO event;
ALTER TABLE event
    RENAME COLUMN block_date TO start_date;
ALTER TABLE event
    RENAME CONSTRAINT block_pkey TO event_pkey;
ALTER TABLE event
    RENAME CONSTRAINT block_number_key TO event_number_key;
ALTER TABLE event
    RENAME CONSTRAINT block_name_ciphertext TO event_name_ciphertext;
ALTER TABLE event
    RENAME CONSTRAINT block_minutes_within_day TO event_minutes_within_day;
ALTER SEQUENCE block_number_seq
    RENAME TO event_number_seq;

ALTER TABLE event
    ALTER COLUMN name DROP NOT NULL,
    ALTER COLUMN time DROP NOT NULL,
    ALTER COLUMN minutes DROP NOT NULL,
    ADD COLUMN habit_id uuid REFERENCES habit (id) ON DELETE CASCADE,
    ADD COLUMN end_date date,
    ADD COLUMN days integer[],
    ADD COLUMN until_date date,
    ADD CONSTRAINT event_name_or_habit
        CHECK ((name IS NULL) = (habit_id IS NOT NULL)),
    ADD CONSTRAINT event_time_with_minutes
        CHECK ((time IS NULL) = (minutes IS NULL)),
    ADD CONSTRAINT event_all_day_never_rings
        CHECK (time IS NOT NULL OR NOT notifies),
    ADD CONSTRAINT event_end_date_only_all_day_once
        CHECK (end_date IS NULL OR (time IS NULL AND days IS NULL)),
    ADD CONSTRAINT event_end_date_after_start
        CHECK (end_date > start_date),
    ADD CONSTRAINT event_until_date_only_weekly
        CHECK (until_date IS NULL OR days IS NOT NULL),
    ADD CONSTRAINT event_until_date_from_start
        CHECK (until_date >= start_date),
    ADD CONSTRAINT event_days_weekdays
        CHECK (cardinality(days) > 0 AND days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]),
    -- As many as the weekdays it holds, so none is twice.
    ADD CONSTRAINT event_days_none_twice
        CHECK (
            cardinality(days) =
                (1 = ANY (days))::int
                + (2 = ANY (days))::int
                + (3 = ANY (days))::int
                + (4 = ANY (days))::int
                + (5 = ANY (days))::int
                + (6 = ANY (days))::int
                + (7 = ANY (days))::int
        );

CREATE INDEX event_habit_id_idx
    ON event (habit_id);

ALTER TABLE task
    ADD COLUMN number integer NOT NULL GENERATED ALWAYS AS IDENTITY
        CONSTRAINT task_number_key UNIQUE,
    ADD COLUMN time time,
    ADD COLUMN minutes integer
        CONSTRAINT task_minutes_within_day CHECK (minutes BETWEEN 1 AND 1439),
    ADD COLUMN notifies boolean,
    ADD CONSTRAINT task_timing_together
        CHECK (num_nulls(time, minutes, notifies) IN (0, 3)),
    ADD CONSTRAINT task_time_needs_planned_date
        CHECK (time IS NULL OR planned_date IS NOT NULL);

COMMENT ON TABLE event IS
    'When one thing happens, once or weekly. The phone schedules its ring itself: the server never rings.';
COMMENT ON COLUMN event.name IS
    'Client-side ciphertext, never readable by the server. NULL = a habit''s event, shown by the habit''s name.';
COMMENT ON COLUMN event.habit_id IS
    'The habit it''s for, NULL = none.';
COMMENT ON COLUMN event.start_date IS
    'The day it starts, by the phone''s calendar. A weekly one falls on its days from here on.';
COMMENT ON COLUMN event.end_date IS
    'The last day of an all-day one spanning days, else NULL.';
COMMENT ON COLUMN event.time IS
    'The phone''s local time, NULL = all day.';
COMMENT ON COLUMN event.minutes IS
    'How long it lasts, past midnight too, NULL = all day.';
COMMENT ON COLUMN event.days IS
    'ISO weekdays it repeats on, 1 Monday to 7 Sunday, NULL = once.';
COMMENT ON COLUMN event.until_date IS
    'The last day a weekly one can fall on, NULL = no end, or not weekly.';
COMMENT ON COLUMN task.number IS
    'Android names an alarm by a number, made from this one.';
COMMENT ON COLUMN task.time IS
    'The phone''s local time on planned_date, NULL = no time.';
COMMENT ON COLUMN task.minutes IS
    'How long it lasts, past midnight too, NULL = no time.';
COMMENT ON COLUMN task.notifies IS
    'Whether the phone rings at time, NULL = no time.';
