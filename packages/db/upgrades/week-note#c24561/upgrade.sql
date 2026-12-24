 -- File: upgrade.sql
 -- Version: week-note#c24561
 -- Parents: mood#fe2b57

CREATE TABLE week_note (
    week_start date PRIMARY KEY
        CONSTRAINT week_note_week_start_monday CHECK (EXTRACT(ISODOW FROM week_start) = 1),
    text text NOT NULL
        CONSTRAINT week_note_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$')
);
COMMENT ON TABLE week_note IS
    'What to change after one week. At most one per week.';
COMMENT ON COLUMN week_note.week_start IS
    'The Monday of the week it looks back on -- a calendar date, not an instant.';
COMMENT ON COLUMN week_note.text IS
    'Client-side ciphertext, never readable by the server.';
