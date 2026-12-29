-- Run this ONCE in phpMyAdmin against your existing CampusHub database.
ALTER TABLE users ADD COLUMN profile_image_url VARCHAR(500) NULL;
