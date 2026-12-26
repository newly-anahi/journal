 -- File: downgrade.sql
 -- Version: week#325536
 -- Parents: prompt-group-days#1918e3

CREATE TABLE week_note (
    week_start date PRIMARY KEY
        CONSTRAINT week_note_week_start_monday CHECK (EXTRACT(ISODOW FROM week_start) = 1),
    text text NOT NULL
        CONSTRAINT week_note_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$')
);

INSERT INTO week_note (week_start, text)
SELECT
    start_date,
    note
FROM week
WHERE note IS NOT NULL;

DROP TABLE habit_week;

DROP TABLE week;

ALTER TABLE habit
    DROP COLUMN active;

COMMENT ON COLUMN habit.times_per_week IS
    'Days per week the habit is meant to happen, 7 for daily.';
COMMENT ON TABLE week_note IS
    'What to change after one week. At most one per week.';
COMMENT ON COLUMN week_note.week_start IS
    'The Monday of the week it looks back on -- a calendar date, not an instant.';
COMMENT ON COLUMN week_note.text IS
    'Client-side ciphertext, never readable by the server.';
