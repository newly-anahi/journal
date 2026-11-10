 -- File: upgrade.sql
 -- Version: app-user#25888b
 -- Parents: bucket-list#9536bb

CREATE TABLE app_user (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    salt text NOT NULL,
    auth_hash text NOT NULL,
    auth_hash_salt text NOT NULL,
    wrapped_dek text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE app_user IS
    'The journal''s one owner -- the primary key admits a single row, so a second user cannot exist.';

COMMENT ON COLUMN app_user.salt IS
    'The client''s PBKDF2 salt, handed back at login so any device can re-derive its keys.';

COMMENT ON COLUMN app_user.auth_hash IS
    'scrypt of the client-derived auth key -- the server never holds the passphrase or the auth key itself.';

COMMENT ON COLUMN app_user.auth_hash_salt IS
    'The server''s own random scrypt salt for auth_hash, unrelated to the client''s salt.';

COMMENT ON COLUMN app_user.wrapped_dek IS
    'The data-encryption key, wrapped by a key only the passphrase can derive -- opaque to the server.';
