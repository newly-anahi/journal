 -- File: downgrade.sql
 -- Version: note-recording#f1c7ff
 -- Parents: event-details#e6e593

-- Fails while a note has a recording: deleting those, files too, is by hand.
ALTER TABLE recording
    ALTER COLUMN entry_id SET NOT NULL;

ALTER TABLE recording
    DROP CONSTRAINT recording_prompt_response_entry;

ALTER TABLE recording
    DROP CONSTRAINT recording_one_owner;

ALTER TABLE recording
    DROP COLUMN note_id;

COMMENT ON COLUMN recording.entry_id IS NULL;
