 -- File: downgrade.sql
 -- Version: recording-prompt-response#95d54a
 -- Parents: encrypt-columns#666ff0

DROP INDEX recording_prompt_response_id_idx;

ALTER TABLE recording
    DROP CONSTRAINT recording_prompt_response_fkey;

ALTER TABLE recording
    DROP COLUMN prompt_response_id;

ALTER TABLE prompt_response
    DROP CONSTRAINT prompt_response_id_entry_id_key;
