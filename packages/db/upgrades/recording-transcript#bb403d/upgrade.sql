 -- File: upgrade.sql
 -- Version: recording-transcript#bb403d
 -- Parents: habit-minimum#100fc8

ALTER TABLE recording ADD COLUMN transcript text
    CONSTRAINT recording_transcript_ciphertext CHECK (transcript IS NULL OR transcript ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$');

COMMENT ON COLUMN recording.transcript IS
    'What was said, NULL = not transcribed. Client-side ciphertext.';
