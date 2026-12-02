-- One-time bootstrap: make the first editor.
-- 1. Supabase → Authentication → Users → "Add user" → enter your email + a password, tick "Auto confirm".
-- 2. Run this in the SQL Editor with your email. After this, create everyone else from the app's Team page.
update public.profiles
set role = 'admin', must_change_password = false
where email = 'you@example.com';
