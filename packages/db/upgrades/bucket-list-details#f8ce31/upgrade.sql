 -- File: upgrade.sql
 -- Version: bucket-list-details#f8ce31
 -- Parents: entry-favorite#43a959

ALTER TABLE bucket_list_item
    ADD COLUMN description text
        CONSTRAINT bucket_list_item_description_ciphertext CHECK (description IS NULL OR description ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    ADD COLUMN location text
        CONSTRAINT bucket_list_item_location_ciphertext CHECK (location IS NULL OR location ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$');

COMMENT ON COLUMN bucket_list_item.description IS
    'More about the item, NULL = none. Client-side ciphertext.';
COMMENT ON COLUMN bucket_list_item.location IS
    'Where it happens: an address, a place name or a maps link, NULL = none. Client-side ciphertext.';
