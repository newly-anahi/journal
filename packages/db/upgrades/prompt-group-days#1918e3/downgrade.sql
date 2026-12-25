 -- File: downgrade.sql
 -- Version: prompt-group-days#1918e3
 -- Parents: drop-bucket-list-tags#bb8d5f

ALTER TABLE prompt_group
    DROP COLUMN days;
