 -- File: upgrade.sql
 -- Version: habit#4aea1d
 -- Parents: review-db#be14da

CREATE TABLE habit (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    text text NOT NULL
        CONSTRAINT habit_text_ciphertext CHECK (text ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$'),
    times_per_week integer NOT NULL CHECK (times_per_week BETWEEN 1 AND 7),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE habit_completion (
    habit_id uuid NOT NULL REFERENCES habit (id) ON DELETE CASCADE,
    done_date date NOT NULL,
    PRIMARY KEY (habit_id, done_date)
);

COMMENT ON TABLE habit IS
    'Something to do on a number of days each week.';
COMMENT ON COLUMN habit.text IS
    'Client-side ciphertext, never readable by the server.';
COMMENT ON COLUMN habit.times_per_week IS
    'Days per week the habit is meant to happen, 7 for daily.';
COMMENT ON TABLE habit_completion IS
    'One day a habit was done. A day counts once.';
COMMENT ON COLUMN habit_completion.done_date IS
    'The day it was done -- a calendar date, not an instant.';
