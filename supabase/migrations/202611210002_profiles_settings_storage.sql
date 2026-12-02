create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_profile_for_new_user on auth.users;
create trigger create_profile_for_new_user
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

insert into public.profiles (id, display_name)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', '')
from auth.users
on conflict (id) do nothing;

create or replace function public.is_portfolio_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'portfolio_admin'
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'admin'
    );
$$;

revoke execute on function public.is_portfolio_admin() from public, anon, authenticated;
grant execute on function public.is_portfolio_admin() to authenticated;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

create policy "Users read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_portfolio_admin());

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create unique index if not exists profiles_single_admin_idx
  on public.profiles (role)
  where role = 'admin';

alter table public.certificates
  add column if not exists storage_bucket text not null default 'portfolio-private';
alter table public.project_media
  add column if not exists storage_bucket text not null default 'portfolio-private';

alter table public.certificates
  add constraint certificates_storage_bucket_check
  check (storage_bucket in ('certificates', 'portfolio-private'));
alter table public.project_media
  add constraint project_media_storage_bucket_check
  check (storage_bucket in ('project-media', 'portfolio-private'));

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

insert into public.site_settings (
  id,
  resume_file_path,
  resume_file_name,
  resume_mime_type,
  resume_is_public,
  resume_bucket
)
select
  'site',
  file_path,
  file_name,
  mime_type,
  is_public,
  'portfolio-private'
from public.site_assets
where asset_key = 'resume'
on conflict (id) do update
set
  resume_file_path = excluded.resume_file_path,
  resume_file_name = excluded.resume_file_name,
  resume_mime_type = excluded.resume_mime_type,
  resume_is_public = excluded.resume_is_public,
  resume_bucket = excluded.resume_bucket;

create trigger set_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select, insert, update on public.site_settings to authenticated;
grant all on public.site_settings to service_role;

create policy "Portfolio admins manage site settings"
  on public.site_settings for all to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('project-media', 'project-media', false, 104857600,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/webm']),
  ('certificates', 'certificates', false, 20971520,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('resumes', 'resumes', false, 20971520,
    array['application/pdf'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Portfolio admins read project media objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'project-media' and public.is_portfolio_admin());
create policy "Portfolio admins upload project media objects"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'project-media' and public.is_portfolio_admin());
create policy "Portfolio admins update project media objects"
  on storage.objects for update to authenticated
  using (bucket_id = 'project-media' and public.is_portfolio_admin())
  with check (bucket_id = 'project-media' and public.is_portfolio_admin());
create policy "Portfolio admins delete project media objects"
  on storage.objects for delete to authenticated
  using (bucket_id = 'project-media' and public.is_portfolio_admin());

create policy "Portfolio admins read certificate objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'certificates' and public.is_portfolio_admin());
create policy "Portfolio admins upload certificate objects"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'certificates' and public.is_portfolio_admin());
create policy "Portfolio admins update certificate objects"
  on storage.objects for update to authenticated
  using (bucket_id = 'certificates' and public.is_portfolio_admin())
  with check (bucket_id = 'certificates' and public.is_portfolio_admin());
create policy "Portfolio admins delete certificate objects"
  on storage.objects for delete to authenticated
  using (bucket_id = 'certificates' and public.is_portfolio_admin());

create policy "Portfolio admins read resume objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and public.is_portfolio_admin());
create policy "Portfolio admins upload resume objects"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'resumes' and public.is_portfolio_admin());
create policy "Portfolio admins update resume objects"
  on storage.objects for update to authenticated
  using (bucket_id = 'resumes' and public.is_portfolio_admin())
  with check (bucket_id = 'resumes' and public.is_portfolio_admin());
create policy "Portfolio admins delete resume objects"
  on storage.objects for delete to authenticated
  using (bucket_id = 'resumes' and public.is_portfolio_admin());
