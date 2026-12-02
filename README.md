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
Then create the first editor: see `supabase/first-admin.sql`. Everyone else is added from the app's Team page.

All security lives in the database (RLS + triggers): creators only ever see their own requests,
and the request workflow (who can change which status) is enforced there, not in the UI.

## Deploy (Vercel)

Import the GitHub repo in Vercel and set the same three environment variables.
`SUPABASE_SERVICE_ROLE_KEY` is secret: server only, never prefixed with `NEXT_PUBLIC_`.
In Supabase → Authentication → URL Configuration, set the Site URL to the Vercel address.
