
-- 1. Add a publishing status to content_pages.
-- Existing records default to draft. Existing Experience,
-- Skill and Certificate publishing remains controlled by
-- their original tables.

alter table public.content_pages
add column if not exists status text not null default 'draft';

alter table public.content_pages
drop constraint if exists content_pages_status_check;

alter table public.content_pages
add constraint content_pages_status_check
check (status in ('draft', 'published'));


-- 2. Allow About as an additional content type.
-- Preserve all existing content types and ownership rules.

alter table public.content_pages
drop constraint if exists content_pages_content_type_check;

alter table public.content_pages
add constraint content_pages_content_type_check
check (
  content_type in ('experience', 'skill', 'certificate', 'about')
);


-- 3. Allow only one About page.

create unique index if not exists content_pages_one_about_idx
on public.content_pages (content_type)
where content_type = 'about';


-- 4. Update public page visibility.
-- Existing content types retain their original publishing rules.
-- About is public only when its own status is published.

drop policy if exists "Published flexible content pages are public"
on public.content_pages;

create policy "Published flexible content pages are public"
on public.content_pages
for select
to anon, authenticated
using (
  (
    content_type = 'about'
    and status = 'published'
  )
  or
  (
    content_type = 'experience'
    and exists (
      select 1
      from public.experiences
      where experiences.id = content_pages.experience_id
        and experiences.status = 'published'
    )
  )
  or
  (
    content_type = 'skill'
    and exists (
      select 1
      from public.skills
      where skills.id = content_pages.skill_id
        and skills.status = 'published'
    )
  )
  or
  (
    content_type = 'certificate'
    and exists (
      select 1
      from public.certificates
      where certificates.id = content_pages.certificate_id
        and certificates.status = 'published'
    )
  )
);


-- 5. Allow public visitors to read media belonging
-- to published flexible content pages.

drop policy if exists "Published flexible page media are public"
on public.project_media;

create policy "Published flexible page media are public"
on public.project_media
for select
to anon, authenticated
using (
  content_page_id is not null
  and exists (
    select 1
    from public.content_pages
    where content_pages.id = project_media.content_page_id
      and (
        (
          content_pages.content_type = 'about'
          and content_pages.status = 'published'
        )
        or
        (
          content_pages.content_type = 'experience'
          and exists (
            select 1 from public.experiences
            where experiences.id = content_pages.experience_id
              and experiences.status = 'published'
          )
        )
        or
        (
          content_pages.content_type = 'skill'
          and exists (
            select 1 from public.skills
            where skills.id = content_pages.skill_id
              and skills.status = 'published'
          )
        )
        or
        (
          content_pages.content_type = 'certificate'
          and exists (
            select 1 from public.certificates
            where certificates.id = content_pages.certificate_id
              and certificates.status = 'published'
          )
        )
      )
  )
);


-- 6. Allow public visitors to read blocks belonging
-- to published flexible content pages.

drop policy if exists "Published flexible page blocks are public"
on public.project_blocks;

create policy "Published flexible page blocks are public"
on public.project_blocks
for select
to anon, authenticated
using (
  content_page_id is not null
  and exists (
    select 1
    from public.content_pages
    where content_pages.id = project_blocks.content_page_id
      and (
        (
          content_pages.content_type = 'about'
          and content_pages.status = 'published'
        )
        or
        (
          content_pages.content_type = 'experience'
          and exists (
            select 1 from public.experiences
            where experiences.id = content_pages.experience_id
              and experiences.status = 'published'
          )
        )
        or
        (
          content_pages.content_type = 'skill'
          and exists (
            select 1 from public.skills
            where skills.id = content_pages.skill_id
              and skills.status = 'published'
          )
        )
        or
        (
          content_pages.content_type = 'certificate'
          and exists (
            select 1 from public.certificates
            where certificates.id = content_pages.certificate_id
              and certificates.status = 'published'
          )
        )
      )
  )
);
