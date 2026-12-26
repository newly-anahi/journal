 -- File: upgrade.sql
 -- Version: lesson#596983
 -- Parents: week-starts-sunday#475a66

CREATE TABLE lesson (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    text text NOT NULL
        CONSTRAINT lesson_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE lesson IS
    'One lesson to be reminded of, one shown with each day.';
COMMENT ON COLUMN lesson.text IS
    'The lesson in the owner''s words. Client-side ciphertext.';
COMMENT ON COLUMN lesson.created_at IS
    'When it was added: it shows from the day after.';
