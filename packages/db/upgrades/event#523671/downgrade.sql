 -- File: downgrade.sql
 -- Version: event#523671
 -- Parents: block#4afb56

-- block holds only named, timed, one-off ones: none is deleted to fit.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM event
        WHERE time IS NULL
            OR days IS NOT NULL
            OR habit_id IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Cannot downgrade: an all-day, weekly or habit event exists, which block can''t hold. Delete those first.';
    END IF;
END $$;

-- A todo's time is dropped.
ALTER TABLE task
    DROP CONSTRAINT task_time_needs_planned_date,
    DROP CONSTRAINT task_timing_together,
    DROP COLUMN notifies,
    DROP COLUMN minutes,
    DROP COLUMN time,
    DROP COLUMN number;

DROP INDEX event_habit_id_idx;

ALTER TABLE event
    DROP CONSTRAINT event_days_none_twice,
    DROP CONSTRAINT event_days_weekdays,
    DROP CONSTRAINT event_until_date_from_start,
    DROP CONSTRAINT event_until_date_only_weekly,
    DROP CONSTRAINT event_end_date_after_start,
    DROP CONSTRAINT event_end_date_only_all_day_once,
    DROP CONSTRAINT event_all_day_never_rings,
    DROP CONSTRAINT event_time_with_minutes,
    DROP CONSTRAINT event_name_or_habit,
    DROP COLUMN until_date,
    DROP COLUMN days,
    DROP COLUMN end_date,
    DROP COLUMN habit_id,
    ALTER COLUMN name SET NOT NULL,
    ALTER COLUMN time SET NOT NULL,
    ALTER COLUMN minutes SET NOT NULL;

ALTER SEQUENCE event_number_seq
    RENAME TO block_number_seq;
ALTER TABLE event
    RENAME CONSTRAINT event_minutes_within_day TO block_minutes_within_day;
ALTER TABLE event
    RENAME CONSTRAINT event_name_ciphertext TO block_name_ciphertext;
ALTER TABLE event
    RENAME CONSTRAINT event_number_key TO block_number_key;
ALTER TABLE event
    RENAME CONSTRAINT event_pkey TO block_pkey;
ALTER TABLE event
    RENAME COLUMN start_date TO block_date;
ALTER TABLE event
    RENAME TO block;

COMMENT ON TABLE block IS
    'Time blocked on one day. The phone schedules its ring itself: the server never rings.';
COMMENT ON COLUMN block.name IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN block.block_date IS
    'The day it starts, by the phone''s calendar.';
COMMENT ON COLUMN block.time IS
    'The phone''s local time.';
COMMENT ON COLUMN block.minutes IS
    'How long it blocks, past midnight too.';
