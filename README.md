# QA/QC Engineer Portfolio

A futuristic, aerospace-inspired portfolio built with Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, and Supabase. Public pages show only published professional content. No experience, skills, certificates, projects, credentials, or contact details are pre-populated.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Supabase setup

The project uses Supabase Auth, PostgreSQL, Row Level Security, and three private Storage buckets. The application requires an existing Supabase project; database and administrator setup must be completed before CRUD, contact persistence, and uploads are available.

1. Create a Supabase project from the [Supabase Dashboard](https://supabase.com/dashboard). Choose a strong database password and a region appropriate for the administrator and site visitors.
2. In **Project Settings → API** (or the project **Connect** dialog), copy the Project URL and publishable key. Do not use a secret/service-role key in browser code.
3. Copy `.env.example` to `.env.local` in the project root and fill in:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (safe for browser use with RLS) |
   | `SUPABASE_SECRET_KEY` | Server-side secret key; never prefix with `NEXT_PUBLIC_` |
   | `ADMIN_EMAIL` | Exact email address of the sole authorized administrator |
   | `CONTACT_RATE_LIMIT_SECRET` | Private random secret of at least 32 characters |

4. Apply migrations in order using either the CLI or SQL Editor (choose one method for the initial setup):
   - **CLI:** Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), then run `supabase login`, `supabase link --project-ref YOUR_PROJECT_REF`, and `supabase db push` from the repository root. The project reference is in the dashboard project URL.
   - **SQL Editor:** Run the migration files in **SQL Editor**, in filename order. If you later switch to the CLI, first mark the manually applied migrations as applied with `supabase migration repair --status applied 202611210001 202611210002 202611210003 202611230001 202611240001 202611240002 202611260001` to avoid reapplying them.
   - [`202611210001_portfolio.sql`](./supabase/migrations/202611210001_portfolio.sql) creates professional-content and contact tables, the contact rate limiter, baseline RLS, and legacy private Storage.
   - [`202611210002_profiles_settings_storage.sql`](./supabase/migrations/202611210002_profiles_settings_storage.sql) adds administrator profiles, editable site settings, separate private buckets, and upload policies. Legacy file references remain supported.
   - [`202611210003_missing_schema_recovery.sql`](./supabase/migrations/202611210003_missing_schema_recovery.sql) is an additive, re-runnable recovery migration for missing application tables, indexes, policies, and private buckets. For a live project with missing tables, it can also be run by itself; it does not drop tables or delete existing rows.
   - [`202611230001_project_builder_foundation.sql`](./supabase/migrations/202611230001_project_builder_foundation.sql) backfills unique project slugs and adds ordered project content blocks with published-project RLS. It preserves project rows and reuses `project_media`.
   - [`202611240001_flexible_content_pages.sql`](./supabase/migrations/202611240001_flexible_content_pages.sql) adds reusable detail pages for existing experience, skill, and certificate records.
   - [`202611240002_admin_session_auth_time_hook.sql`](./supabase/migrations/202611240002_admin_session_auth_time_hook.sql) adds a non-table-changing Auth hook that places each session's stable creation time in its signed `auth_time` access-token claim.
   - [`202611260001_about_content_page.sql`](./supabase/migrations/202611260001_about_content_page.sql) adds one draft-by-default About page to the existing flexible content editor. Apply it after `202611240001_flexible_content_pages.sql`; it preserves existing pages and media.
5. In **Authentication → Sign In / Providers**, disable public sign-ups. Create the administrator account manually in **Authentication → Users**; there is no registration flow in this application. Use the same email as `ADMIN_EMAIL`.
6. In the Supabase SQL Editor, promote that account in both trusted role locations (replace the placeholder with the `ADMIN_EMAIL` value):

   ```sql
   update auth.users
   set raw_app_meta_data =
     coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"portfolio_admin"}'::jsonb
   where lower(email) = lower('ADMIN_EMAIL_HERE');

   update public.profiles
   set role = 'admin'
   where id = (
     select id from auth.users
     where lower(email) = lower('ADMIN_EMAIL_HERE')
   );
   ```

   Confirm each statement updates exactly one row. Then sign in again so the refreshed session token includes the administrator app metadata.
7. Restart the Next.js server. The private dashboard is at `/admin/login`.

`profiles.role` and the signed `app_metadata.role` claim must both identify the authorized admin. Server routes verify the user, configured admin email, and profile role; database policies use the trusted JWT claim and profile role. The service-role key is used only in server modules for contact submission insertion, signed URLs, and privileged file cleanup.

Administrator sessions expire three hours after successful authentication. The deadline is based on Supabase's verified `auth_time` claim, so refreshes and user activity do not extend it. Expired sessions are rejected by the server, signed out locally, and redirected to the login page; no project-wide Supabase session-timebox change is required.

The About page is managed from the admin dashboard's **About** tab. It remains unpublished until an administrator adds a profile heading and explicitly publishes it. The homepage hero uses the published About heading, introduction, and selected portrait; no personal details are populated by default.

After applying migration `202611240002`, enable **Authentication → Hooks → Custom Access Token Hook** in the hosted Supabase Dashboard and select `public.admin_session_auth_time_hook`. Local Supabase uses the equivalent hook entry in `supabase/config.toml`. If another custom access token hook is already configured, merge this timestamp logic into it rather than replacing it. Sign in again after enabling the hook so the access token contains the signed `auth_time` claim used by the three-hour limit.

All three buckets (`project-media`, `certificates`, `resumes`) are private. RLS allows uploads and deletion only to the administrator. The server issues short-lived download URLs only after confirming a published record (or published resume setting); do not change these buckets to public. Size and MIME allow-lists are set in the migration and validated again by the application.

### Troubleshooting `PGRST205` for projects

The projects table is already defined in [`202611210001_portfolio.sql`](./supabase/migrations/202611210001_portfolio.sql); do not create a second `projects` table. It has `id`, `title`, `description`, `category`, `start_date`, `end_date`, `cover_media_id`, `status`, `created_at`, and `updated_at`. `project_media.project_id` references `projects.id`, while `projects.cover_media_id` references `project_media.id`. The migration grants public `SELECT` with a `status = 'published'` RLS policy, and restricts writes to the authorized administrator. Migration 002 adds the `status, created_at` index used by the public listing.

`getPublishedProjects()` first selects published `projects` ordered by `created_at DESC`, then selects `project_media` by those project IDs ordered by `sort_order`. The current application also uses `profiles`, `experiences`, `skill_categories`, `skills`, `certificates`, `project_media`, `contact_submissions`, `site_settings`, and the `consume_contact_rate_limit` function (backed by `contact_rate_limits`). The old `site_assets` table is retained for migration compatibility.

The project builder foundation migration adds a unique `projects.slug` and `project_blocks` (`type`, JSONB `content`, and `sort_order`). Blocks use a fixed type allow-list and reference uploaded items by IDs in the existing `project_media` table; files and media records are not duplicated.

If `/rest/v1/projects` returns `PGRST205`, first check the project reference in `.env.local` against the Supabase Dashboard URL. In **SQL Editor**, run the complete contents of `202611210003_missing_schema_recovery.sql`, then `202611230001_project_builder_foundation.sql`. These additive migrations preserve existing rows; do not create a second `projects` or `project_media` table.

After the recovery migration completes, verify the table and columns in SQL Editor:

```sql
select to_regclass('public.projects') as projects_table;

select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'projects'
order by ordinal_position;
```

`projects_table` should return `public.projects`. Then refresh PostgREST's schema cache:

```sql
NOTIFY pgrst, 'reload schema';
```

Finally, retry `GET /rest/v1/projects?select=id&limit=1` with the publishable key. An HTTP 200 (including an empty JSON array when there are no published projects) verifies the table is exposed; it does not verify administrator CRUD or media uploads.

## Content management

The admin dashboard supports:

- Experience, skills and categories, certificates, and projects with draft/published states.
- Certificate PDFs/images, multiple project images/videos/PDFs, cover-image selection, media ordering, and resume PDF replacement.
- Private contact-message review, read/unread status, and deletion.
- Delete confirmations and server-side validation.

Upload validation allows PDF, JPEG, PNG, WebP, MP4, and WebM files. Certificate images/documents and resumes are limited to 20 MB; project videos may be up to 100 MB. The contact form validates on the client and server, requires an email or international-format phone number, uses a honeypot, rate-limits submissions in PostgreSQL, and deduplicates retries using an idempotency key. Only the server-side contact handler can insert messages; public clients have no read or write grant for private submissions.

## Verification

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run supabase:check
```

`npm run supabase:check` initializes the Supabase JavaScript client from `.env.local` and checks the Auth health endpoint. It does not create database tables or users. After installing the Supabase CLI and linking a local project, run `supabase test db` for database policy tests. Use `supabase status` for local setup and test in a separate local project before applying production migrations.

## Official references

- [Supabase SSR with Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Custom claims and role-based access control](https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac)
- [Postgres Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Database testing with the Supabase CLI](https://supabase.com/docs/guides/database/testing)
