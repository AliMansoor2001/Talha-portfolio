-- Add reusable detail pages for existing experience, skill, and certificate records.
-- Existing project tables and their records remain in place.

create table if not exists public.content_pages (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  content_type text not null check (content_type in ('experience', 'skill', 'certificate')),
  experience_id uuid unique references public.experiences(id) on delete cascade,
  skill_id uuid unique references public.skills(id) on delete cascade,
  certificate_id uuid unique references public.certificates(id) on delete cascade,
  slug text not null,
  summary text not null default '',
  cover_media_id uuid references public.project_media(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint content_pages_owner_check check (
    (content_type = 'experience' and experience_id is not null and skill_id is null and certificate_id is null)
    or (content_type = 'skill' and experience_id is null and skill_id is not null and certificate_id is null)
    or (content_type = 'certificate' and experience_id is null and skill_id is null and certificate_id is not null)
  ),
  constraint content_pages_slug_format_check check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

alter table public.project_media
  alter column project_id drop not null;
alter table public.project_media
  add column if not exists content_page_id uuid
    references public.content_pages(id) on delete cascade;

alter table public.project_blocks
  alter column project_id drop not null;
alter table public.project_blocks
  add column if not exists content_page_id uuid
    references public.content_pages(id) on delete cascade;

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.project_media'::regclass
      and conname = 'project_media_single_owner_check'
  ) then
    alter table public.project_media
      add constraint project_media_single_owner_check
      check ((project_id is not null) <> (content_page_id is not null));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.project_blocks'::regclass
      and conname = 'project_blocks_single_owner_check'
  ) then
    alter table public.project_blocks
      add constraint project_blocks_single_owner_check
      check ((project_id is not null) <> (content_page_id is not null));
  end if;
end
$migration$;

create unique index if not exists content_pages_type_slug_uidx
  on public.content_pages (content_type, slug);
create index if not exists content_pages_experience_idx
  on public.content_pages (experience_id) where experience_id is not null;
create index if not exists content_pages_skill_idx
  on public.content_pages (skill_id) where skill_id is not null;
create index if not exists content_pages_certificate_idx
  on public.content_pages (certificate_id) where certificate_id is not null;
create index if not exists project_media_content_page_order_idx
  on public.project_media (content_page_id, sort_order) where content_page_id is not null;
create index if not exists project_blocks_content_page_order_idx
  on public.project_blocks (content_page_id, sort_order) where content_page_id is not null;

do $migration$
declare
  source_row record;
  page_id uuid;
  base_slug text;
  candidate text;
  suffix integer;
begin
  for source_row in
    select 'experience'::text as content_type, id as record_id, job_title as title, description
    from public.experiences
    union all
    select 'skill', id, name, description
    from public.skills
    union all
    select 'certificate', id, title, description
    from public.certificates
  loop
    if not exists (
      select 1 from public.content_pages
      where content_type = source_row.content_type
        and (
          experience_id = source_row.record_id
          or skill_id = source_row.record_id
          or certificate_id = source_row.record_id
        )
    ) then
      page_id := pg_catalog.gen_random_uuid();
      base_slug := pg_catalog.btrim(
        pg_catalog.regexp_replace(
          pg_catalog.lower(coalesce(source_row.title, '')),
          '[^a-z0-9]+',
          '-',
          'g'
        ),
        '-'
      );
      if base_slug = '' then
        base_slug := source_row.content_type;
      end if;

      candidate := base_slug;
      if exists (
        select 1 from public.content_pages
        where content_type = source_row.content_type and slug = candidate
      ) then
        candidate := base_slug || '-' || pg_catalog.replace(page_id::text, '-', '');
      end if;
      suffix := 2;
      while exists (
        select 1 from public.content_pages
        where content_type = source_row.content_type and slug = candidate
      ) loop
        candidate := base_slug || '-' ||
          pg_catalog.replace(page_id::text, '-', '') || '-' || suffix::text;
        suffix := suffix + 1;
      end loop;

      insert into public.content_pages (
        id, content_type, experience_id, skill_id, certificate_id, slug, summary
      )
      values (
        page_id,
        source_row.content_type,
        case when source_row.content_type = 'experience' then source_row.record_id end,
        case when source_row.content_type = 'skill' then source_row.record_id end,
        case when source_row.content_type = 'certificate' then source_row.record_id end,
        candidate,
        left(coalesce(source_row.description, ''), 500)
      );
    end if;
  end loop;
end
$migration$;

create or replace function public.set_content_page_slug()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  base_slug text;
  candidate text;
  suffix integer;
begin
  base_slug := pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.lower(coalesce(nullif(pg_catalog.btrim(new.slug), ''), new.content_type)),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-'
  );
  if base_slug = '' then
    base_slug := new.content_type;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(new.content_type || ':' || base_slug)
  );
  candidate := base_slug;
  if exists (
    select 1 from public.content_pages
    where content_type = new.content_type
      and slug = candidate
      and id is distinct from new.id
  ) then
    candidate := base_slug || '-' || pg_catalog.replace(new.id::text, '-', '');
  end if;
  suffix := 2;
  while exists (
    select 1 from public.content_pages
    where content_type = new.content_type
      and slug = candidate
      and id is distinct from new.id
  ) loop
    candidate := base_slug || '-' ||
      pg_catalog.replace(new.id::text, '-', '') || '-' || suffix::text;
    suffix := suffix + 1;
  end loop;

  new.slug := candidate;
  return new;
end;
$function$;

drop trigger if exists content_pages_set_slug on public.content_pages;
create trigger content_pages_set_slug
  before insert or update of slug, content_type on public.content_pages
  for each row execute function public.set_content_page_slug();

drop trigger if exists content_pages_set_updated_at on public.content_pages;
create trigger content_pages_set_updated_at
  before update on public.content_pages
  for each row execute function public.set_updated_at();

create or replace function public.validate_content_page_cover()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.cover_media_id is not null and not exists (
    select 1 from public.project_media
    where id = new.cover_media_id
      and content_page_id = new.id
      and media_type = 'image'
  ) then
    raise exception 'Cover media must be an image owned by this content page';
  end if;
  return new;
end;
$function$;

drop trigger if exists content_pages_validate_cover on public.content_pages;
create constraint trigger content_pages_validate_cover
  after insert or update of cover_media_id on public.content_pages
  deferrable initially deferred
  for each row execute function public.validate_content_page_cover();

alter table public.content_pages enable row level security;
revoke all on public.content_pages from anon, authenticated;
grant select on public.content_pages to anon, authenticated;
grant insert, update, delete on public.content_pages to authenticated;
grant all on public.content_pages to service_role;

do $migration$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'content_pages'
      and policyname = 'Published flexible content pages are public'
  ) then
    create policy "Published flexible content pages are public"
      on public.content_pages for select to anon, authenticated
      using (
        (content_type = 'experience' and exists (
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
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'content_pages'
      and policyname = 'Portfolio admins manage flexible content pages'
  ) then
    create policy "Portfolio admins manage flexible content pages"
      on public.content_pages for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_blocks'
      and policyname = 'Published flexible content blocks are public'
  ) then
    create policy "Published flexible content blocks are public"
      on public.project_blocks for select to anon, authenticated
      using (
        content_page_id is not null and exists (
          select 1 from public.content_pages
          where content_pages.id = project_blocks.content_page_id
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_blocks'
      and policyname = 'Portfolio admins manage flexible content blocks'
  ) then
    create policy "Portfolio admins manage flexible content blocks"
      on public.project_blocks for all to authenticated
      using (public.is_portfolio_admin() and content_page_id is not null)
      with check (
        public.is_portfolio_admin()
        and content_page_id is not null
        and exists (
          select 1 from public.content_pages
          where content_pages.id = project_blocks.content_page_id
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_media'
      and policyname = 'Published flexible content media is public'
  ) then
    create policy "Published flexible content media is public"
      on public.project_media for select to anon, authenticated
      using (
        content_page_id is not null and exists (
          select 1 from public.content_pages
          where content_pages.id = project_media.content_page_id
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_media'
      and policyname = 'Portfolio admins manage flexible content media'
  ) then
    create policy "Portfolio admins manage flexible content media"
      on public.project_media for all to authenticated
      using (public.is_portfolio_admin() and content_page_id is not null)
      with check (
        public.is_portfolio_admin()
        and content_page_id is not null
        and exists (
          select 1 from public.content_pages
          where content_pages.id = project_media.content_page_id
        )
      );
  end if;
end
$migration$;

revoke execute on function public.set_content_page_slug() from public, anon, authenticated;
revoke execute on function public.validate_content_page_cover() from public, anon, authenticated;
