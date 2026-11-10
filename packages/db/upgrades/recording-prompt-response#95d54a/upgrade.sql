 -- File: upgrade.sql
 -- Version: recording-prompt-response#95d54a
 -- Parents: encrypt-columns#666ff0

-- Composite foreign-key target: lets recording prove its prompt response belongs to the same entry.
ALTER TABLE prompt_response
    ADD CONSTRAINT prompt_response_id_entry_id_key UNIQUE (id, entry_id);

ALTER TABLE recording
    ADD COLUMN prompt_response_id uuid;

ALTER TABLE recording
    ADD CONSTRAINT recording_prompt_response_fkey
    FOREIGN KEY (prompt_response_id, entry_id)
    REFERENCES prompt_response (id, entry_id) ON DELETE CASCADE;

CREATE INDEX recording_prompt_response_id_idx ON recording (prompt_response_id);

COMMENT ON COLUMN recording.prompt_response_id IS
    'The prompt this recording answers -- NULL for a recording of the entry''s journal body. The composite key with entry_id means a recording can only answer a prompt of its own entry.';
