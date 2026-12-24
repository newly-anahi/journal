 -- File: upgrade.sql
 -- Version: mood#fe2b57
 -- Parents: task-planned-date#3f9620

CREATE TABLE mood (
    mood_date date PRIMARY KEY,
    value text NOT NULL
        CONSTRAINT mood_value_ciphertext CHECK (value ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$')
);

COMMENT ON TABLE mood IS
    'How one day felt. At most one per day, with or without an entry.';
COMMENT ON COLUMN mood.mood_date IS
    'The day it is about -- a calendar date, not an instant.';
COMMENT ON COLUMN mood.value IS
    'Client-side ciphertext, never readable by the server.';
