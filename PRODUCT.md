# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind CSS, Supabase (Postgres, Auth, Row Level Security) as the backend, hosted free on Vercel Hobby. Chosen in planning; the user delegated the frontend choice.

## Users

- **Influencers / creators**: shoot raw footage, upload it to their own Google Drive, and need to hand it to an editor and get the finished cut back without chasing anyone on chat. They use the app on phone and laptop equally.
- **Admins** manage accounts, see all requests, and assign work to editors or themselves.
- **Editors** see their assigned requests, work through revisions, and deliver finished cuts. Both staff roles use the app on phone and laptop.

## Product Purpose

Skite Studio is the handoff desk between creators and editors. A creator files a request (title, brief, raw Drive link, platform, format, deadline); an editor picks it up, moves it through statuses, and delivers the final Drive link, which only that creator sees. Success: no request lost in chat, every creator knows the status of every video at a glance, and editors work from one queue.

## Positioning

An internal tool, not a marketplace. Videos never touch the app: it tracks links, briefs, status, revisions and who owns what.

## Operating Context

- Raw and final files live in Google Drive; the app stores links only. Link sharing permissions are a known friction point.
- Accounts are created by an admin using email and a temporary password. Everyone changes their temporary password on first login.
- Status flow: submitted → assigned → in progress → delivered → completed, with a revision loop from delivered back into editing. Creators can cancel a submitted request, and admins can cancel open requests or reopen closed requests with a reason.
- Every delivery is kept as a version (v1, v2…).

## Capabilities and Constraints

- Three roles: `admin`, `editor`, and `influencer` (creator). Each request has at most one assigned editor or admin.
- Free tiers only (Supabase free, Vercel Hobby). Non-commercial/internal use.
- Undecided: email notifications (planned for v2).

## Brand Commitments

Name: **Skite Studio**. Light and dark themes that follow the device setting.

Visual style pinned by the user (2026-12-02, reference image of a consulting site): light grey page, white rounded cards, lime + black + sky-blue accents, light tightly-set Geist headings, small mono capital labels with a leading dot ("• DASHBOARD"), pill buttons with a black circular arrow badge, bento KPI cards. No hero section in the app. This replaced the earlier hand-painted poster direction.

## Evidence on Hand

None. No logo, testimonials or imagery supplied; do not fabricate any.

## Product Principles

1. Status is the product: every screen answers "where is my video?" first.
2. One queue, no chasing. Everything a creator or editor needs is on the request page.
3. Links, not files: be clear and honest about Drive access issues.
4. Fast on a phone, dense on a laptop.

## Accessibility & Inclusion

WCAG 2.1 AA as the baseline: keyboard reachable, visible focus, colour never the only status signal.
