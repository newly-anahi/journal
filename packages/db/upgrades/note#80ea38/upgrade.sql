 -- File: upgrade.sql
 -- Version: note#80ea38
 -- Parents: notification#d65630

CREATE TABLE note (
    id uuid PRIMARY KEY,
    text text NOT NULL
        CONSTRAINT note_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE note IS
    'One page of text outside the days. Its first line is its name.';
COMMENT ON COLUMN note.id IS
    'Made by the client, so one sent twice is one row.';
COMMENT ON COLUMN note.text IS
    'The whole page. Client-side ciphertext.';
COMMENT ON COLUMN note.updated_at IS
    'When it was last saved.';
