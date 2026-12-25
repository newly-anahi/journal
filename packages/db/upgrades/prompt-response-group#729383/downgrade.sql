 -- File: downgrade.sql
 -- Version: prompt-response-group#729383
 -- Parents: recording-transcript#bb403d

ALTER TABLE prompt_response
    DROP COLUMN prompt_group_id;
