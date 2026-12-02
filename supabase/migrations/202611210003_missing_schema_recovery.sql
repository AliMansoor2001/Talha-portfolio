-- Additive recovery migration for the tables used by the QHSE portfolio.
-- Safe to run when the tables already exist: it does not drop tables or rows.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.experiences (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  job_title text not null,
  start_date date not null,
  end_date date,
  is_current boolean not null default false,
  description text not null,
  achievements text[] not null default '{}',
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_current or end_date is null),
  check (end_date is null or end_date >= start_date)
);

create table if not exists public.skill_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.skill_categories(id) on delete cascade,
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  issuer text not null,
  issue_date date,
  expiry_date date,
  description text not null default '',
  file_path text,
  file_name text,
  storage_bucket text not null default 'portfolio-private',
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (issue_date is null or expiry_date is null or expiry_date >= issue_date),
  constraint recovery_certificates_storage_bucket_check
    check (storage_bucket in ('certificates', 'portfolio-private'))
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category text not null default '',
  start_date date,
  end_date date,
  cover_media_id uuid,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_date is null or end_date is null or end_date >= start_date)
);

create table if not exists public.project_media (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  media_type text not null check (media_type in ('image', 'video', 'document')),
  file_path text not null unique,
  file_name text not null,
  mime_type text not null,
  storage_bucket text not null default 'portfolio-private',
  caption text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint recovery_project_media_storage_bucket_check
    check (storage_bucket in ('project-media', 'portfolio-private'))
);

alter table public.certificates
  add column if not exists storage_bucket text not null default 'portfolio-private';
alter table public.project_media
  add column if not exists storage_bucket text not null default 'portfolio-private';

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.certificates'::regclass
      and conname = 'recovery_certificates_storage_bucket_check'
  ) then
    alter table public.certificates
      add constraint recovery_certificates_storage_bucket_check
      check (storage_bucket in ('certificates', 'portfolio-private'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.project_media'::regclass
      and conname = 'recovery_project_media_storage_bucket_check'
  ) then
    alter table public.project_media
      add constraint recovery_project_media_storage_bucket_check
      check (storage_bucket in ('project-media', 'portfolio-private'));
  end if;
end
$migration$;

do $migration$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.projects'::regclass
      and conname = 'projects_cover_media_id_fkey'
  ) then
    alter table public.projects
      add constraint projects_cover_media_id_fkey
      foreign key (cover_media_id)
      references public.project_media(id)
      on delete set null;
  end if;
end
$migration$;

create table if not exists public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text,
  phone text,
  subject text not null,
  message text not null,
  idempotency_key uuid not null unique,
  ip_hash text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);

create table if not exists public.contact_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);

create table if not exists public.site_assets (
  asset_key text primary key,
  file_path text not null,
  file_name text not null,
  mime_type text not null,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  id text primary key default 'site' check (id = 'site'),
  site_title text not null default 'QA/QC Engineer | Precision in Every Detail',
  site_description text not null default 'QA/QC Engineer in construction and engineering, currently pursuing a Master''s degree.',
  resume_file_path text,
  resume_file_name text,
  resume_mime_type text,
  resume_is_public boolean not null default false,
  resume_bucket text not null default 'resumes'
    check (resume_bucket in ('resumes', 'portfolio-private')),
  updated_at timestamptz not null default now(),
  check (
    (resume_file_path is null and resume_file_name is null and resume_mime_type is null)
    or (resume_file_path is not null and resume_file_name is not null and resume_mime_type = 'application/pdf')
  )
);

insert into public.site_settings (id)
values ('site')
on conflict (id) do nothing;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

create or replace function public.is_portfolio_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'portfolio_admin'
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'admin'
    );
$function$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

do $migration$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and tgfoid = 'public.create_profile_for_new_user()'::regprocedure
      and not tgisinternal
  ) then
    create trigger recovery_create_profile_for_new_user
      after insert on auth.users
      for each row execute function public.create_profile_for_new_user();
  end if;
end
$migration$;

insert into public.profiles (id, display_name)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', '')
from auth.users
on conflict (id) do nothing;

create unique index if not exists profiles_single_admin_idx
  on public.profiles (role)
  where role = 'admin';
create index if not exists experiences_public_order_idx
  on public.experiences (status, sort_order, start_date desc);
create index if not exists skill_categories_order_idx
  on public.skill_categories (sort_order);
create index if not exists skills_category_status_order_idx
  on public.skills (category_id, status, sort_order);
create index if not exists certificates_public_issue_date_idx
  on public.certificates (status, issue_date desc nulls last);
create index if not exists projects_public_created_idx
  on public.projects (status, created_at desc);
create index if not exists project_media_project_order_idx
  on public.project_media (project_id, sort_order);
create index if not exists contact_submissions_created_idx
  on public.contact_submissions (created_at desc);
create index if not exists contact_submissions_unread_created_idx
  on public.contact_submissions (created_at desc)
  where not is_read;

do $migration$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles',
    'experiences',
    'skill_categories',
    'skills',
    'certificates',
    'projects',
    'project_media',
    'contact_submissions',
    'contact_rate_limits',
    'site_assets',
    'site_settings'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end
$migration$;

create or replace function public.consume_contact_rate_limit(
  p_ip_hash text,
  p_idempotency_key uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  allowed boolean;
begin
  if exists (
    select 1
    from public.contact_submissions
    where idempotency_key = p_idempotency_key
  ) then
    return true;
  end if;

  delete from public.contact_rate_limits
  where window_started_at < now() - interval '1 day';

  insert into public.contact_rate_limits (ip_hash, window_started_at, request_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
  set
    window_started_at = case
      when public.contact_rate_limits.window_started_at < now() - interval '15 minutes' then now()
      else public.contact_rate_limits.window_started_at
    end,
    request_count = case
      when public.contact_rate_limits.window_started_at < now() - interval '15 minutes' then 1
      else public.contact_rate_limits.request_count + 1
    end;

  select request_count <= 5 into allowed
  from public.contact_rate_limits
  where ip_hash = p_ip_hash;

  return allowed;
end;
$function$;

revoke all on public.profiles, public.experiences, public.skill_categories,
  public.skills, public.certificates, public.projects, public.project_media,
  public.contact_submissions, public.contact_rate_limits, public.site_assets,
  public.site_settings
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant select on public.experiences, public.skill_categories, public.skills,
  public.certificates, public.projects, public.project_media
  to anon, authenticated;
grant insert, update, delete on public.experiences, public.skill_categories,
  public.skills, public.certificates, public.projects, public.project_media,
  public.contact_submissions, public.site_assets, public.site_settings
  to authenticated;
grant select on public.contact_submissions, public.site_assets, public.site_settings
  to authenticated;
grant all on public.profiles, public.experiences, public.skill_categories,
  public.skills, public.certificates, public.projects, public.project_media,
  public.contact_submissions, public.contact_rate_limits, public.site_assets,
  public.site_settings
  to service_role;

revoke execute on function public.is_portfolio_admin() from public, anon, authenticated;
grant execute on function public.is_portfolio_admin() to authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke execute on function public.consume_contact_rate_limit(text, uuid)
  from public, anon, authenticated;
grant execute on function public.consume_contact_rate_limit(text, uuid) to service_role;

do $migration$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname in ('Recovery: users read own profile', 'Users read their own profile')) then
    create policy "Recovery: users read own profile" on public.profiles
      for select to authenticated
      using (id = (select auth.uid()) or public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'experiences' and policyname in ('Recovery: published experience is public', 'Published experience is public')) then
    create policy "Recovery: published experience is public" on public.experiences
      for select to anon, authenticated using (status = 'published');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'experiences' and policyname in ('Recovery: admins manage experience', 'Portfolio admins manage experience')) then
    create policy "Recovery: admins manage experience" on public.experiences
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'skill_categories' and policyname in ('Recovery: published skill categories are public', 'Skill categories are public')) then
    create policy "Recovery: published skill categories are public" on public.skill_categories
      for select to anon, authenticated
      using (
        exists (
          select 1 from public.skills
          where skills.category_id = skill_categories.id
            and skills.status = 'published'
        )
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'skill_categories' and policyname in ('Recovery: admins manage skill categories', 'Portfolio admins manage skill categories')) then
    create policy "Recovery: admins manage skill categories" on public.skill_categories
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'skills' and policyname in ('Recovery: published skills are public', 'Published skills are public')) then
    create policy "Recovery: published skills are public" on public.skills
      for select to anon, authenticated using (status = 'published');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'skills' and policyname in ('Recovery: admins manage skills', 'Portfolio admins manage skills')) then
    create policy "Recovery: admins manage skills" on public.skills
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'certificates' and policyname in ('Recovery: published certificates are public', 'Published certificates are public')) then
    create policy "Recovery: published certificates are public" on public.certificates
      for select to anon, authenticated using (status = 'published');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'certificates' and policyname in ('Recovery: admins manage certificates', 'Portfolio admins manage certificates')) then
    create policy "Recovery: admins manage certificates" on public.certificates
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'projects' and policyname in ('Recovery: published projects are public', 'Published projects are public')) then
    create policy "Recovery: published projects are public" on public.projects
      for select to anon, authenticated using (status = 'published');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'projects' and policyname in ('Recovery: admins manage projects', 'Portfolio admins manage projects')) then
    create policy "Recovery: admins manage projects" on public.projects
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_media' and policyname in ('Recovery: media for published projects is public', 'Media for published projects is public')) then
    create policy "Recovery: media for published projects is public" on public.project_media
      for select to anon, authenticated
      using (
        exists (
          select 1 from public.projects
          where projects.id = project_media.project_id
            and projects.status = 'published'
        )
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_media' and policyname in ('Recovery: admins manage project media', 'Portfolio admins manage project media')) then
    create policy "Recovery: admins manage project media" on public.project_media
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (
        public.is_portfolio_admin()
        and exists (
          select 1 from public.projects where projects.id = project_media.project_id
        )
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contact_submissions' and policyname in ('Recovery: admins manage contact submissions', 'Portfolio admins manage contact submissions')) then
    create policy "Recovery: admins manage contact submissions" on public.contact_submissions
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_assets' and policyname in ('Recovery: admins manage site assets', 'Portfolio admins manage site assets')) then
    create policy "Recovery: admins manage site assets" on public.site_assets
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_settings' and policyname in ('Recovery: admins manage site settings', 'Portfolio admins manage site settings')) then
    create policy "Recovery: admins manage site settings" on public.site_settings
      for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
end
$migration$;

do $migration$
begin
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.profiles'::regclass and not tgisinternal) then
    create trigger recovery_set_profiles_updated_at before update on public.profiles
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.experiences'::regclass and not tgisinternal) then
    create trigger recovery_set_experiences_updated_at before update on public.experiences
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.skill_categories'::regclass and not tgisinternal) then
    create trigger recovery_set_skill_categories_updated_at before update on public.skill_categories
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.skills'::regclass and not tgisinternal) then
    create trigger recovery_set_skills_updated_at before update on public.skills
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.certificates'::regclass and not tgisinternal) then
    create trigger recovery_set_certificates_updated_at before update on public.certificates
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.projects'::regclass and not tgisinternal) then
    create trigger recovery_set_projects_updated_at before update on public.projects
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.site_assets'::regclass and not tgisinternal) then
    create trigger recovery_set_site_assets_updated_at before update on public.site_assets
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgfoid = 'public.set_updated_at()'::regprocedure and tgrelid = 'public.site_settings'::regclass and not tgisinternal) then
    create trigger recovery_set_site_settings_updated_at before update on public.site_settings
      for each row execute function public.set_updated_at();
  end if;
end
$migration$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('portfolio-private', 'portfolio-private', false, 104857600,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/webm']),
  ('project-media', 'project-media', false, 104857600,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/webm']),
  ('certificates', 'certificates', false, 20971520,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('resumes', 'resumes', false, 20971520,
    array['application/pdf'])
on conflict (id) do nothing;

do $migration$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Recovery: admins read portfolio assets') then
    create policy "Recovery: admins read portfolio assets" on storage.objects
      for select to authenticated
      using (
        bucket_id in ('portfolio-private', 'project-media', 'certificates', 'resumes')
        and public.is_portfolio_admin()
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Recovery: admins upload portfolio assets') then
    create policy "Recovery: admins upload portfolio assets" on storage.objects
      for insert to authenticated
      with check (
        bucket_id in ('portfolio-private', 'project-media', 'certificates', 'resumes')
        and public.is_portfolio_admin()
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Recovery: admins update portfolio assets') then
    create policy "Recovery: admins update portfolio assets" on storage.objects
      for update to authenticated
      using (
        bucket_id in ('portfolio-private', 'project-media', 'certificates', 'resumes')
        and public.is_portfolio_admin()
      )
      with check (
        bucket_id in ('portfolio-private', 'project-media', 'certificates', 'resumes')
        and public.is_portfolio_admin()
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Recovery: admins delete portfolio assets') then
    create policy "Recovery: admins delete portfolio assets" on storage.objects
      for delete to authenticated
      using (
        bucket_id in ('portfolio-private', 'project-media', 'certificates', 'resumes')
        and public.is_portfolio_admin()
      );
  end if;
end
$migration$;
