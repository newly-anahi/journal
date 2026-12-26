 -- File: downgrade.sql
 -- Version: week-starts-sunday#475a66
 -- Parents: week#325536

ALTER TABLE week
    DROP CONSTRAINT week_start_date_sunday;

UPDATE week
SET start_date = start_date + 1;

ALTER TABLE week
    ADD CONSTRAINT week_start_date_monday CHECK (EXTRACT(ISODOW FROM start_date) = 1);

COMMENT ON TABLE week IS
    'One week, Monday to Sunday: its habits and its note.';
COMMENT ON COLUMN week.start_date IS
    'The Monday it starts on -- a calendar date, not an instant.';
