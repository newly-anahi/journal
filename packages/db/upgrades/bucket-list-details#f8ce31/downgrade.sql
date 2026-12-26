 -- File: downgrade.sql
 -- Version: bucket-list-details#f8ce31
 -- Parents: entry-favorite#43a959

ALTER TABLE bucket_list_item
    DROP COLUMN description,
    DROP COLUMN location;
