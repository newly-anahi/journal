 -- File: downgrade.sql
 -- Version: drop-bucket-list-tags#bb8d5f
 -- Parents: task-checklist#976747

-- Both tables come back empty.
CREATE TABLE tag (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL
);

-- NOT VALID, as it was.
ALTER TABLE tag
    ADD CONSTRAINT tag_name_ciphertext CHECK (name ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$') NOT VALID;

CREATE TABLE bucket_list_tag (
    bucket_list_item_id uuid NOT NULL REFERENCES bucket_list_item (id) ON DELETE CASCADE,
    tag_id uuid NOT NULL REFERENCES tag (id) ON DELETE CASCADE,
    PRIMARY KEY (bucket_list_item_id, tag_id)
);

CREATE INDEX bucket_list_tag_tag_id_idx ON bucket_list_tag (tag_id);

COMMENT ON COLUMN tag.name IS
    'Client-side ciphertext, never readable by the server. Not UNIQUE: each encryption uses a random IV, so equal names differ.';
