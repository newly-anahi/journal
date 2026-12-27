 -- File: upgrade.sql
 -- Version: photo#407678
 -- Parents: task-repeat#c29876

CREATE TABLE photo (
    id uuid PRIMARY KEY,
    entry_id uuid NOT NULL REFERENCES entry (id) ON DELETE CASCADE,
    path text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL
);

CREATE INDEX photo_entry_id_idx ON photo (entry_id);

COMMENT ON TABLE photo IS
    'A photo of a day. Each file is a JPEG the client made and encrypted, so there is no mime type.';
COMMENT ON COLUMN photo.id IS
    'Made by the client, so a photo sent twice is one row.';
COMMENT ON COLUMN photo.created_at IS
    'When it was picked, not when it arrived. A millisecond apart in the picker''s order, which orders a day''s photos.';
