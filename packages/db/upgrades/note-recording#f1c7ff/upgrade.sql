 -- File: upgrade.sql
 -- Version: note-recording#f1c7ff
 -- Parents: event-details#e6e593

ALTER TABLE recording
    ALTER COLUMN entry_id DROP NOT NULL;

ALTER TABLE recording
    ADD COLUMN note_id uuid REFERENCES note (id) ON DELETE CASCADE;

ALTER TABLE recording
    ADD CONSTRAINT recording_one_owner
        CHECK (num_nonnulls(entry_id, note_id) = 1);

-- The key to prompt_response checks nothing without an entry_id.
ALTER TABLE recording
    ADD CONSTRAINT recording_prompt_response_entry
        CHECK (prompt_response_id IS NULL OR entry_id IS NOT NULL);

CREATE INDEX recording_note_id_idx
    ON recording (note_id);

COMMENT ON COLUMN recording.entry_id IS
    'The day this is a recording of, NULL for a note''s.';
COMMENT ON COLUMN recording.note_id IS
    'The note this is a recording of, NULL for a day''s. Exactly one of the two is set.';
