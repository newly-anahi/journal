 -- File: downgrade.sql
 -- Version: recording-transcript#bb403d
 -- Parents: habit-minimum#100fc8

ALTER TABLE recording DROP COLUMN transcript;
