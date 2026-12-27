 -- File: upgrade.sql
 -- Version: notification#d65630
 -- Parents: photo#407678

CREATE TABLE notification (
    id uuid PRIMARY KEY,
    number integer NOT NULL GENERATED ALWAYS AS IDENTITY UNIQUE,
    name text NOT NULL
        CONSTRAINT notification_name_ciphertext CHECK (name ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    time time NOT NULL,
    days integer[] NOT NULL
        CONSTRAINT notification_days_weekdays
        CHECK (cardinality(days) > 0 AND days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]),
    minutes integer
        CONSTRAINT notification_minutes_within_day CHECK (minutes BETWEEN 1 AND 1439),
    todos boolean NOT NULL,
    notifies boolean NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE TABLE notification_habit (
    notification_id uuid NOT NULL REFERENCES notification (id) ON DELETE CASCADE,
    habit_id uuid NOT NULL REFERENCES habit (id) ON DELETE CASCADE,

    PRIMARY KEY (notification_id, habit_id)
);

CREATE INDEX notification_habit_habit_id_idx ON notification_habit (habit_id);

COMMENT ON TABLE notification IS
    'A time of day the phone plans for. The phone schedules it itself: the server never rings.';
COMMENT ON COLUMN notification.id IS
    'Made by the phone, so one sent twice is one row.';
COMMENT ON COLUMN notification.number IS
    'Android names an alarm by a number, made from this one.';
COMMENT ON COLUMN notification.name IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN notification.time IS
    'The phone''s local time.';
COMMENT ON COLUMN notification.days IS
    'ISO weekdays, 1 Monday to 7 Sunday.';
COMMENT ON COLUMN notification.minutes IS
    'How long it blocks, NULL = no time.';
COMMENT ON COLUMN notification.todos IS
    'Whether it lists the day''s todos.';
COMMENT ON COLUMN notification.notifies IS
    'Whether the phone rings.';
COMMENT ON TABLE notification_habit IS
    'A habit a notification holds.';
