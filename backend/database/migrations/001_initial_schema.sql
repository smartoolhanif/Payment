-- PayNest Initial Migration (001_initial_schema.sql)
-- Canonical schema definition lives in backend/database/schema.sql.
-- This migration records the initial schema version marker; cli/migrate.php runs schema.sql first on empty databases.
INSERT IGNORE INTO migrations (filename) VALUES ('001_initial_schema.sql');
