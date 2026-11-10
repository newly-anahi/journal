 -- File: downgrade.sql
 -- Version: encrypt-columns#666ff0
 -- Parents: app-user#25888b

-- Fails if the tag table holds duplicate names; the encrypted values would
-- also stay ciphertext, so decrypt them first.
ALTER TABLE tag ADD CONSTRAINT tag_name_key UNIQUE (name);

COMMENT ON COLUMN entry.name IS
    'Short label for the entry, editable independently of body. Always set by the application -- defaults to a formatted date when not explicitly provided at creation.';
COMMENT ON COLUMN entry.body IS
    'The main journaling text for this day, independent of any attached prompts. An entry with zero attached prompts is still fully journal-able via this field alone.';
COMMENT ON COLUMN prompt_response.prompt_text IS
    'A frozen snapshot of the prompt''s wording at the time it was attached to this entry -- not a reference to the prompt row. Keeps past responses stable if a prompt''s wording is edited later, and means deleting a prompt is never blocked by existing responses.';
COMMENT ON COLUMN prompt_response.response IS
    'NULL until answered -- attaching a group''s prompts to an entry does not require responding to them immediately.';
COMMENT ON COLUMN prompt.text IS NULL;
COMMENT ON COLUMN prompt_group.name IS NULL;
COMMENT ON COLUMN prompt_group.description IS NULL;
COMMENT ON COLUMN task.text IS NULL;
COMMENT ON COLUMN bucket_list_item.text IS NULL;
COMMENT ON COLUMN tag.name IS NULL;
