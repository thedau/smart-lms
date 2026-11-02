-- Run once as the database owner on RDS (or the previous PostgreSQL host).
-- Replace the email below with an EXISTING account you own.
-- Does not create an account or password and refuses to run if an admin exists.
BEGIN;
LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE bootstrap_admin_target (email text NOT NULL) ON COMMIT DROP;
INSERT INTO bootstrap_admin_target VALUES ('REPLACE_WITH_YOUR_EXISTING_ACCOUNT_EMAIL');

DO $$
DECLARE
 target_email text;
 target_id uuid;
BEGIN
 SELECT lower(trim(email)) INTO target_email FROM bootstrap_admin_target;
 IF target_email = lower('REPLACE_WITH_YOUR_EXISTING_ACCOUNT_EMAIL') OR position('@' IN target_email) = 0 THEN
  RAISE EXCEPTION 'Replace the placeholder with the email of an existing account you own';
 END IF;
 IF EXISTS (SELECT 1 FROM users WHERE role = 'admin') THEN
  RAISE EXCEPTION 'An administrator already exists. Sign in with that account to manage roles';
 END IF;
 SELECT id INTO target_id FROM users WHERE email = target_email;
 IF target_id IS NULL THEN
  RAISE EXCEPTION 'Account not found. Register on Smart LMS first, then use that exact email';
 END IF;
 UPDATE users SET role = 'admin' WHERE id = target_id;
 UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = target_id;
END $$;

SELECT u.email, u.role FROM users u JOIN bootstrap_admin_target t ON u.email = lower(trim(t.email));
COMMIT;
