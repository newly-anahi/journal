 -- File: upgrade.sql
 -- Version: task-details#6c7714
 -- Parents: prompt-response-group#729383

ALTER TABLE task
    ADD COLUMN description text
        CONSTRAINT task_description_ciphertext CHECK (description IS NULL OR description ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    ADD COLUMN location text
        CONSTRAINT task_location_ciphertext CHECK (location IS NULL OR location ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$');

COMMENT ON COLUMN task.description IS
    'More about the task, NULL = none. Client-side ciphertext.';
COMMENT ON COLUMN task.location IS
    'Where it happens: an address, a place name or a maps link, NULL = none. Client-side ciphertext.';
