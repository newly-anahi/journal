 -- File: upgrade.sql
 -- Version: review-db#be14da
 -- Parents: recording-prompt-response#95d54a

-- ============= Cascades =============

ALTER TABLE prompt
    DROP CONSTRAINT prompt_group_id_fkey,
    ADD CONSTRAINT prompt_group_id_fkey
        FOREIGN KEY (group_id) REFERENCES prompt_group (id) ON DELETE CASCADE;

ALTER TABLE bucket_list_tag
    DROP CONSTRAINT bucket_list_tag_bucket_list_item_id_fkey,
    ADD CONSTRAINT bucket_list_tag_bucket_list_item_id_fkey
        FOREIGN KEY (bucket_list_item_id) REFERENCES bucket_list_item (id) ON DELETE CASCADE,
    DROP CONSTRAINT bucket_list_tag_tag_id_fkey,
    ADD CONSTRAINT bucket_list_tag_tag_id_fkey
        FOREIGN KEY (tag_id) REFERENCES tag (id) ON DELETE CASCADE;

ALTER TABLE bucket_list_completion
    DROP CONSTRAINT bucket_list_completion_bucket_list_item_id_fkey,
    ADD CONSTRAINT bucket_list_completion_bucket_list_item_id_fkey
        FOREIGN KEY (bucket_list_item_id) REFERENCES bucket_list_item (id) ON DELETE CASCADE;

-- ============= Indexes on referencing columns =============

CREATE INDEX recording_entry_id_idx ON recording (entry_id);
CREATE INDEX prompt_response_entry_id_idx ON prompt_response (entry_id);
CREATE INDEX prompt_group_id_idx ON prompt (group_id);
CREATE INDEX bucket_list_completion_bucket_list_item_id_idx ON bucket_list_completion (bucket_list_item_id);
CREATE INDEX bucket_list_tag_tag_id_idx ON bucket_list_tag (tag_id);

-- ============= Ciphertext checks =============

-- The shape `isCiphertext` checks: `v1.` + base64 of at least 28 bytes (12-byte IV + 16-byte tag).
-- NOT VALID: a database that still holds plaintext rows can migrate. New and
-- updated rows are checked at once. `yarn db:encrypt-existing` validates them.
-- Until then, any UPDATE of a plaintext row fails, even one touching another column.
ALTER TABLE entry
    ADD CONSTRAINT entry_name_ciphertext CHECK (name ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID,
    ADD CONSTRAINT entry_body_ciphertext CHECK (body IS NULL OR body ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

ALTER TABLE prompt_response
    ADD CONSTRAINT prompt_response_prompt_text_ciphertext CHECK (prompt_text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID,
    ADD CONSTRAINT prompt_response_response_ciphertext CHECK (response IS NULL OR response ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

ALTER TABLE prompt
    ADD CONSTRAINT prompt_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

ALTER TABLE prompt_group
    ADD CONSTRAINT prompt_group_name_ciphertext CHECK (name ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID,
    ADD CONSTRAINT prompt_group_description_ciphertext CHECK (description IS NULL OR description ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

ALTER TABLE task
    ADD CONSTRAINT task_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

ALTER TABLE bucket_list_item
    ADD CONSTRAINT bucket_list_item_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

ALTER TABLE tag
    ADD CONSTRAINT tag_name_ciphertext CHECK (name ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

-- ============= Dropped columns, duration check =============

ALTER TABLE prompt DROP COLUMN archived;
ALTER TABLE recording DROP COLUMN size_bytes;
ALTER TABLE recording ADD CONSTRAINT recording_duration_ms_nonneg CHECK (duration_ms >= 0);

-- ============= Comments =============

COMMENT ON COLUMN prompt.group_id IS NULL;

COMMENT ON COLUMN entry.name IS
    'Client-side ciphertext, never readable by the server. Short label for the entry, editable independently of body.';
COMMENT ON COLUMN entry.body IS
    'Client-side ciphertext, never readable by the server. The free-form journal text for this day, independent of attached prompts.';
COMMENT ON TABLE prompt_response IS
    'One prompt''s wording, attached to an entry, and the answer to it.';
COMMENT ON COLUMN prompt_response.prompt_text IS
    'Client-side ciphertext, never readable by the server. A copy of the prompt''s wording when it was attached -- not a reference to the prompt row.';
COMMENT ON COLUMN prompt_response.response IS
    'Client-side ciphertext, never readable by the server. The answer to prompt_text.';
COMMENT ON COLUMN prompt.text IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN prompt_group.name IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN prompt_group.description IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN task.text IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN bucket_list_item.text IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN tag.name IS
    'Client-side ciphertext, never readable by the server. Not UNIQUE: each encryption uses a random IV, so equal names differ.';
COMMENT ON COLUMN app_user.salt IS
    'The client''s PBKDF2 salt for deriving its keys from the passphrase.';
COMMENT ON COLUMN recording.prompt_response_id IS
    'The prompt this recording answers -- NULL for a recording of the entry body.';
COMMENT ON TABLE bucket_list_completion IS
    'One time a bucket list item was done.';
COMMENT ON COLUMN bucket_list_completion.done_date IS
    'The day it was done -- a calendar date, not an instant.';
COMMENT ON CONSTRAINT entry_entry_date_unique ON entry IS
    'One entry per day. Tasks and bucket list completions find a day''s entry by date.';
