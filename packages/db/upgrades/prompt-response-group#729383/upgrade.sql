 -- File: upgrade.sql
 -- Version: prompt-response-group#729383
 -- Parents: recording-transcript#bb403d

ALTER TABLE prompt_response
    ADD COLUMN prompt_group_id uuid NULL REFERENCES prompt_group (id) ON DELETE SET NULL;
CREATE INDEX
    ON prompt_response (prompt_group_id);
COMMENT ON COLUMN prompt_response.prompt_group_id IS
    'The set the question came from. NULL: typed onto the entry, older than this column, or its set was deleted.';
