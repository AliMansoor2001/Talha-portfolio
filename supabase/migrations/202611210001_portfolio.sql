create extension if not exists pgcrypto;

create or replace function public.is_portfolio_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'portfolio_admin';
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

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
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (issue_date is null or expiry_date is null or expiry_date >= issue_date)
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
  caption text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'projects_cover_media_id_fkey'
  ) then
    alter table public.projects
      add constraint projects_cover_media_id_fkey
      foreign key (cover_media_id) references public.project_media(id)
      on delete set null;
  end if;
end $$;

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

create trigger set_experiences_updated_at
  before update on public.experiences
  for each row execute function public.set_updated_at();
create trigger set_skill_categories_updated_at
  before update on public.skill_categories
  for each row execute function public.set_updated_at();
create trigger set_skills_updated_at
  before update on public.skills
  for each row execute function public.set_updated_at();
create trigger set_certificates_updated_at
  before update on public.certificates
  for each row execute function public.set_updated_at();
create trigger set_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();
create trigger set_site_assets_updated_at
  before update on public.site_assets
  for each row execute function public.set_updated_at();

create or replace function public.consume_contact_rate_limit(
  p_ip_hash text,
  p_idempotency_key uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if exists (
    select 1 from public.contact_submissions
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
$$;

alter table public.experiences enable row level security;
alter table public.skill_categories enable row level security;
alter table public.skills enable row level security;
alter table public.certificates enable row level security;
alter table public.projects enable row level security;
alter table public.project_media enable row level security;
alter table public.contact_submissions enable row level security;
alter table public.contact_rate_limits enable row level security;
alter table public.site_assets enable row level security;

create policy "Published experience is public"
  on public.experiences for select to anon, authenticated
  using (status = 'published');
create policy "Portfolio admins manage experience"
  on public.experiences for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

create policy "Skill categories are public"
  on public.skill_categories for select to anon, authenticated
  using (
    exists (
      select 1 from public.skills
      where skills.category_id = skill_categories.id
        and skills.status = 'published'
    )
  );
create policy "Portfolio admins manage skill categories"
  on public.skill_categories for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

create policy "Published skills are public"
  on public.skills for select to anon, authenticated
  using (status = 'published');
create policy "Portfolio admins manage skills"
  on public.skills for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

create policy "Published certificates are public"
  on public.certificates for select to anon, authenticated
  using (status = 'published');
create policy "Portfolio admins manage certificates"
  on public.certificates for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

create policy "Published projects are public"
  on public.projects for select to anon, authenticated
  using (status = 'published');
create policy "Portfolio admins manage projects"
  on public.projects for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

create policy "Media for published projects is public"
  on public.project_media for select to anon, authenticated
  using (
    exists (
      select 1 from public.projects
      where projects.id = project_media.project_id
        and projects.status = 'published'
    )
  );
create policy "Portfolio admins manage project media"
  on public.project_media for all to authenticated
  using (public.is_portfolio_admin())
  with check (
    public.is_portfolio_admin()
    and exists (
      select 1 from public.projects
      where projects.id = project_media.project_id
    )
  );

create policy "Portfolio admins manage contact submissions"
  on public.contact_submissions for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());
create policy "Portfolio admins manage site assets"
  on public.site_assets for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

revoke all on public.experiences, public.skill_categories, public.skills,
  public.certificates, public.projects, public.project_media,
  public.contact_submissions, public.contact_rate_limits, public.site_assets
  from anon, authenticated;

grant select on public.experiences, public.skill_categories, public.skills,
  public.certificates, public.projects, public.project_media
  to anon, authenticated;
grant insert, update, delete on public.experiences, public.skill_categories,
  public.skills, public.certificates, public.projects, public.project_media,
  public.contact_submissions, public.site_assets to authenticated;
grant select on public.contact_submissions, public.site_assets to authenticated;
grant all on public.contact_submissions, public.contact_rate_limits, public.site_assets
  to service_role;
grant all on public.experiences, public.skill_categories, public.skills,
  public.certificates, public.projects, public.project_media to service_role;
grant execute on function public.consume_contact_rate_limit(text, uuid) to service_role;
revoke execute on function public.consume_contact_rate_limit(text, uuid) from public, anon, authenticated;
revoke execute on function public.is_portfolio_admin() from public, anon, authenticated;
grant execute on function public.is_portfolio_admin() to authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-private',
  'portfolio-private',
  false,
  104857600,
  array[
    'image/jpeg', 'image/png', 'image/webp',
    'application/pdf', 'video/mp4', 'video/webm'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Portfolio admins read private assets"
  on storage.objects for select to authenticated
  using (bucket_id = 'portfolio-private' and public.is_portfolio_admin());
create policy "Portfolio admins upload private assets"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio-private' and public.is_portfolio_admin());
create policy "Portfolio admins update private assets"
  on storage.objects for update to authenticated
  using (bucket_id = 'portfolio-private' and public.is_portfolio_admin())
  with check (bucket_id = 'portfolio-private' and public.is_portfolio_admin());
create policy "Portfolio admins delete private assets"
  on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio-private' and public.is_portfolio_admin());
