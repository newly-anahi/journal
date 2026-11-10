 -- File: downgrade.sql
 -- Version: review-db#be14da
 -- Parents: recording-prompt-response#95d54a

-- ============= Comments =============

COMMENT ON CONSTRAINT entry_entry_date_unique ON entry IS
    'Highly useful for implicit task/bucket-list link.';
COMMENT ON COLUMN bucket_list_completion.done_date IS
    'One row per time the item was done. Day, not a moment -- see piqued-sql.md.';
COMMENT ON TABLE bucket_list_completion IS NULL;
COMMENT ON COLUMN recording.prompt_response_id IS
    'The prompt this recording answers -- NULL for a recording of the entry''s journal body. The composite key with entry_id means a recording can only answer a prompt of its own entry.';
COMMENT ON COLUMN app_user.salt IS
    'The client''s PBKDF2 salt, handed back at login so any device can re-derive its keys.';
COMMENT ON COLUMN tag.name IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. Not UNIQUE: each encryption uses a random IV, so equal names differ. The client dedupes by decrypted name.';
COMMENT ON COLUMN bucket_list_item.text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN task.text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN prompt_group.description IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN prompt_group.name IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. The client sorts by the decrypted name.';
COMMENT ON COLUMN prompt.text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN prompt_response.response IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. NULL until answered.';
COMMENT ON COLUMN prompt_response.prompt_text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. A frozen snapshot of the prompt''s wording at the time it was attached to this entry, copied as-is from prompt.text (one key encrypts everything, so the copy stays valid).';
COMMENT ON TABLE prompt_response IS
    'One row per prompt attached to an entry (via adding its group). Created up front with response = NULL when a group is added; answered independently and asynchronously after that.';
COMMENT ON COLUMN entry.body IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. The main journaling text for this day, independent of any attached prompts.';
COMMENT ON COLUMN entry.name IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. Short label for the entry, editable independently of body. The client always sends it, defaulting to a formatted date.';
COMMENT ON COLUMN prompt.group_id IS
    'Every prompt belongs to exactly one group -- there are no standalone prompts. Entries only ever gain prompts by adding a whole group.';

-- ============= Dropped columns, duration check =============

ALTER TABLE recording DROP CONSTRAINT recording_duration_ms_nonneg;
-- Sizes are gone: restored rows read 0.
ALTER TABLE recording ADD COLUMN size_bytes bigint NOT NULL DEFAULT 0;
ALTER TABLE recording ALTER COLUMN size_bytes DROP DEFAULT;
ALTER TABLE prompt ADD COLUMN archived boolean NOT NULL DEFAULT false;

-- ============= Ciphertext checks =============

ALTER TABLE tag DROP CONSTRAINT tag_name_ciphertext;
ALTER TABLE bucket_list_item DROP CONSTRAINT bucket_list_item_text_ciphertext;
ALTER TABLE task DROP CONSTRAINT task_text_ciphertext;
ALTER TABLE prompt_group
    DROP CONSTRAINT prompt_group_description_ciphertext,
    DROP CONSTRAINT prompt_group_name_ciphertext;
ALTER TABLE prompt DROP CONSTRAINT prompt_text_ciphertext;
ALTER TABLE prompt_response
    DROP CONSTRAINT prompt_response_response_ciphertext,
    DROP CONSTRAINT prompt_response_prompt_text_ciphertext;
ALTER TABLE entry
    DROP CONSTRAINT entry_body_ciphertext,
    DROP CONSTRAINT entry_name_ciphertext;

-- ============= Indexes on referencing columns =============

DROP INDEX bucket_list_tag_tag_id_idx;
DROP INDEX bucket_list_completion_bucket_list_item_id_idx;
DROP INDEX prompt_group_id_idx;
DROP INDEX prompt_response_entry_id_idx;
DROP INDEX recording_entry_id_idx;

-- ============= Cascades =============

ALTER TABLE bucket_list_completion
    DROP CONSTRAINT bucket_list_completion_bucket_list_item_id_fkey,
    ADD CONSTRAINT bucket_list_completion_bucket_list_item_id_fkey
        FOREIGN KEY (bucket_list_item_id) REFERENCES bucket_list_item (id);

ALTER TABLE bucket_list_tag
    DROP CONSTRAINT bucket_list_tag_tag_id_fkey,
    ADD CONSTRAINT bucket_list_tag_tag_id_fkey
        FOREIGN KEY (tag_id) REFERENCES tag (id),
    DROP CONSTRAINT bucket_list_tag_bucket_list_item_id_fkey,
    ADD CONSTRAINT bucket_list_tag_bucket_list_item_id_fkey
        FOREIGN KEY (bucket_list_item_id) REFERENCES bucket_list_item (id);

ALTER TABLE prompt
    DROP CONSTRAINT prompt_group_id_fkey,
    ADD CONSTRAINT prompt_group_id_fkey
        FOREIGN KEY (group_id) REFERENCES prompt_group (id);
