 -- File: upgrade.sql
 -- Version: bucket-list#9536bb
 -- Parents: entry-date-unique#35c4a9

CREATE TABLE bucket_list_item (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    text text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tag (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE
);

CREATE TABLE bucket_list_tag (
    bucket_list_item_id uuid NOT NULL REFERENCES bucket_list_item (id),
    tag_id uuid NOT NULL REFERENCES tag (id),
    PRIMARY KEY (bucket_list_item_id, tag_id)
);

CREATE TABLE bucket_list_completion (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_list_item_id uuid NOT NULL REFERENCES bucket_list_item (id),
    done_date date NOT NULL
);

COMMENT ON COLUMN bucket_list_completion.done_date IS
    'One row per time the item was done. Day, not a moment -- see piqued-sql.md.';
