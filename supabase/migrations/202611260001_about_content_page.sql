-- Add one editable About page to the existing flexible content-page system.
-- Apply after 202611240001_flexible_content_pages.sql.

alter table public.content_pages
  add column if not exists title text not null default '',
  add column if not exists status text not null default 'draft';

alter table public.content_pages
  drop constraint if exists content_pages_content_type_check;
alter table public.content_pages
  add constraint content_pages_content_type_check
  check (content_type in ('experience', 'skill', 'certificate', 'about'));

alter table public.content_pages
  drop constraint if exists content_pages_owner_check;
alter table public.content_pages
  add constraint content_pages_owner_check check (
    (content_type = 'experience' and experience_id is not null and skill_id is null and certificate_id is null)
    or (content_type = 'skill' and experience_id is null and skill_id is not null and certificate_id is null)
    or (content_type = 'certificate' and experience_id is null and skill_id is null and certificate_id is not null)
    or (content_type = 'about' and experience_id is null and skill_id is null and certificate_id is null)
  );

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.content_pages'::regclass
      and conname = 'content_pages_status_check'
  ) then
    alter table public.content_pages
      add constraint content_pages_status_check
      check (status in ('draft', 'published'));
  end if;
end
$migration$;

create unique index if not exists content_pages_about_singleton_uidx
  on public.content_pages ((content_type))
  where content_type = 'about';

drop policy if exists "Published flexible content pages are public"
  on public.content_pages;
create policy "Published flexible content pages are public"
  on public.content_pages for select to anon, authenticated
  using (
    (content_type = 'about' and status = 'published')
    or (content_type = 'experience' and exists (
      select 1 from public.experiences
      where experiences.id = content_pages.experience_id
        and experiences.status = 'published'
    ))
    or (content_type = 'skill' and exists (
      select 1 from public.skills
      where skills.id = content_pages.skill_id
        and skills.status = 'published'
    ))
    or (content_type = 'certificate' and exists (
      select 1 from public.certificates
      where certificates.id = content_pages.certificate_id
        and certificates.status = 'published'
    ))
  );

insert into public.content_pages (
  content_type,
  experience_id,
  skill_id,
  certificate_id,
  slug,
  title,
  summary,
  status
)
values ('about', null, null, null, 'about', '', '', 'draft')
on conflict (content_type, slug) do nothing;
