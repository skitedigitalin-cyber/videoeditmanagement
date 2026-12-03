# Skite Studio

Creators hand raw footage (Google Drive links) to the editing team and get finished cuts back.
Next.js 16 + Supabase (Postgres, Auth, Row Level Security). Hosted on Vercel.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the three values from Supabase → Project Settings → API Keys
npm run dev                  # http://localhost:3000
```

## Database

Run the files in `supabase/migrations/` in order (Supabase SQL Editor or `supabase db push`).
Then create the first admin using `supabase/first-admin.sql`. Admins add editors and creators from the Team page. Disable public signup in the Supabase Auth settings.

Admins can see and assign every request, including to themselves. Editors see assigned work. Creators see their own requests and approve or request changes on the latest delivered cut. PostgreSQL enforces the workflow, including when requests come directly through the API.

Before applying the app update to an existing deployment, apply migrations 0005–0007 on staging and review `private.requests_needing_review` for pre-existing status or assignment problems. Reassign open work as needed. If a request is marked Delivered without a cut, an admin can cancel and reopen it with reasons so the editor can deliver a real version. Existing admins retain their roles. After identifying genuine admins, an operator can change a former editor's Auth app metadata `role` to `editor`. The profile follows automatically.

With a disposable Supabase database, run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/workflow.sql` to exercise the workflow and permission checks. The test data rolls back.

To provision the local dummy editor after applying the migrations, point `.env.local` at loopback Supabase and run:

```bash
node --env-file=.env.local scripts/create-demo-editor.mjs
```

The script creates `demo-editor@example.test` with a generated temporary password. Sign in, change the password, then assign the account a request from the admin dashboard.

## Deploy (Vercel)

Import the GitHub repo in Vercel and set the same three environment variables.
`SUPABASE_SERVICE_ROLE_KEY` is secret: server only, never prefixed with `NEXT_PUBLIC_`.
In Supabase → Authentication → URL Configuration, set the Site URL to the Vercel address.
