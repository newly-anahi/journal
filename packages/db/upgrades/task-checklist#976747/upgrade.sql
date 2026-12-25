 -- File: upgrade.sql
 -- Version: task-checklist#976747
 -- Parents: task-details#6c7714

ALTER TABLE task
    ADD COLUMN checklist text
        CONSTRAINT task_checklist_ciphertext CHECK (checklist IS NULL OR checklist ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$');

COMMENT ON COLUMN task.checklist IS
    'Items to tick off, each a text and whether it''s done, NULL = none. Client-side ciphertext.';
