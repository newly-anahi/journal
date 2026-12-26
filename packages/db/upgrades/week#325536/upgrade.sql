 -- File: upgrade.sql
 -- Version: week#325536
 -- Parents: prompt-group-days#1918e3

CREATE TABLE week (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    start_date date NOT NULL UNIQUE
        CONSTRAINT week_start_date_monday CHECK (EXTRACT(ISODOW FROM start_date) = 1),
    note text
        CONSTRAINT week_note_ciphertext CHECK (note IS NULL OR note ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$')
);

CREATE TABLE habit_week (
    week_id uuid NOT NULL REFERENCES week (id) ON DELETE CASCADE,
    habit_id uuid NOT NULL REFERENCES habit (id) ON DELETE CASCADE,
    times_per_week integer NOT NULL CHECK (times_per_week BETWEEN 1 AND 7),
    PRIMARY KEY (week_id, habit_id)
);

CREATE INDEX ON habit_week (habit_id);

ALTER TABLE habit
    ADD COLUMN active boolean NOT NULL DEFAULT true;

INSERT INTO week (start_date, note)
SELECT
    week_start,
    text
FROM week_note;

DROP TABLE week_note;

COMMENT ON TABLE week IS
    'One week, Monday to Sunday: its habits and its note.';
COMMENT ON COLUMN week.start_date IS
    'The Monday it starts on -- a calendar date, not an instant.';
COMMENT ON COLUMN week.note IS
    'What to change after it, NULL = none. Client-side ciphertext.';
COMMENT ON TABLE habit_week IS
    'One habit a week asked for.';
COMMENT ON COLUMN habit_week.times_per_week IS
    'Days that week asked for, 7 for daily.';
COMMENT ON COLUMN habit.times_per_week IS
    'Days per week each new week asks for, 7 for daily.';
COMMENT ON COLUMN habit.active IS
    'False once stopped: new weeks don''t ask for it.';
