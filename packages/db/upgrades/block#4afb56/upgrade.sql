 -- File: upgrade.sql
 -- Version: block#4afb56
 -- Parents: note#80ea38

CREATE TABLE block (
    id uuid PRIMARY KEY,
    number integer NOT NULL GENERATED ALWAYS AS IDENTITY UNIQUE,
    name text NOT NULL
        CONSTRAINT block_name_ciphertext CHECK (name ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    block_date date NOT NULL,
    time time NOT NULL,
    minutes integer NOT NULL
        CONSTRAINT block_minutes_within_day CHECK (minutes BETWEEN 1 AND 1439),
    notifies boolean NOT NULL
);

COMMENT ON TABLE block IS
    'Time blocked on one day. The phone schedules its ring itself: the server never rings.';
COMMENT ON COLUMN block.id IS
    'Made by the phone, so one sent twice is one row.';
COMMENT ON COLUMN block.number IS
    'Android names an alarm by a number, made from this one.';
COMMENT ON COLUMN block.name IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN block.block_date IS
    'The day it starts, by the phone''s calendar.';
COMMENT ON COLUMN block.time IS
    'The phone''s local time.';
COMMENT ON COLUMN block.minutes IS
    'How long it blocks, past midnight too.';
COMMENT ON COLUMN block.notifies IS
    'Whether the phone rings.';
