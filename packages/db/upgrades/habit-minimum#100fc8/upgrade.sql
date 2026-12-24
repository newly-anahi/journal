 -- File: upgrade.sql
 -- Version: habit-minimum#100fc8
 -- Parents: week-note#c24561

ALTER TABLE habit ADD COLUMN minimum text
    CONSTRAINT habit_minimum_ciphertext CHECK (minimum IS NULL OR minimum ~ '^v1\.[A-Za-z0-9+/]{38,}={0,2}$');

COMMENT ON COLUMN habit.minimum IS
    'Smallest version that still counts as done, NULL = none. Client-side ciphertext.';
