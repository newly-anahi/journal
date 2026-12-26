 -- File: upgrade.sql
 -- Version: week-starts-sunday#475a66
 -- Parents: week#325536

ALTER TABLE week
    DROP CONSTRAINT week_start_date_monday;

-- The Sunday before shares six of the week's seven days.
UPDATE week
SET start_date = start_date - 1;

ALTER TABLE week
    ADD CONSTRAINT week_start_date_sunday CHECK (EXTRACT(ISODOW FROM start_date) = 7);

COMMENT ON TABLE week IS
    'One week, Sunday to Saturday: its habits and its note.';
COMMENT ON COLUMN week.start_date IS
    'The Sunday it starts on -- a calendar date, not an instant.';
