 -- File: upgrade.sql
 -- Version: encrypt-columns#666ff0
 -- Parents: app-user#25888b

ALTER TABLE tag DROP CONSTRAINT tag_name_key;

COMMENT ON COLUMN entry.name IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. Short label for the entry, editable independently of body. The client always sends it, defaulting to a formatted date.';
COMMENT ON COLUMN entry.body IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. The main journaling text for this day, independent of any attached prompts.';
COMMENT ON COLUMN prompt_response.prompt_text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. A frozen snapshot of the prompt''s wording at the time it was attached to this entry, copied as-is from prompt.text (one key encrypts everything, so the copy stays valid).';
COMMENT ON COLUMN prompt_response.response IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. NULL until answered.';
COMMENT ON COLUMN prompt.text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN prompt_group.name IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. The client sorts by the decrypted name.';
COMMENT ON COLUMN prompt_group.description IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN task.text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN bucket_list_item.text IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server.';
COMMENT ON COLUMN tag.name IS
    'Holds client-side ciphertext (v1.<base64>), never readable by the server. Not UNIQUE: each encryption uses a random IV, so equal names differ. The client dedupes by decrypted name.';
