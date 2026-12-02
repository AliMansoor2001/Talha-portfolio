-- Add stable project slugs and ordered, validated project content blocks.
-- This migration preserves existing project rows and media.

alter table public.projects
  add column if not exists slug text;

do $migration$
declare
  project_row record;
  base_slug text;
  candidate text;
  suffix integer;
begin
  for project_row in
    select id, title
    from public.projects
    where slug is null or pg_catalog.btrim(slug) = ''
    order by created_at, id
  loop
    base_slug := pg_catalog.btrim(
      pg_catalog.regexp_replace(
        pg_catalog.lower(coalesce(project_row.title, '')),
        '[^a-z0-9]+',
        '-',
        'g'
      ),
      '-'
    );
    if base_slug = '' then
      base_slug := 'project';
    end if;

    candidate := base_slug;
    if exists (
      select 1 from public.projects
      where slug = candidate and id <> project_row.id
    ) then
      candidate := base_slug || '-' || pg_catalog.replace(project_row.id::text, '-', '');
    end if;

    suffix := 2;
    while exists (
      select 1 from public.projects
      where slug = candidate and id <> project_row.id
    ) loop
      candidate := base_slug || '-' ||
        pg_catalog.replace(project_row.id::text, '-', '') || '-' || suffix::text;
      suffix := suffix + 1;
    end loop;

    update public.projects
    set slug = candidate
    where id = project_row.id;
  end loop;
end
$migration$;

alter table public.projects
  alter column slug set not null;

create unique index if not exists projects_slug_uidx
  on public.projects (slug);

do $migration$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.projects'::regclass
      and conname = 'projects_slug_format_check'
  ) then
    alter table public.projects
      add constraint projects_slug_format_check
      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
end
$migration$;

create or replace function public.set_project_slug()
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
      pg_catalog.lower(
        coalesce(
          nullif(pg_catalog.btrim(new.slug), ''),
          new.title,
          ''
        )
      ),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-'
  );
  if base_slug = '' then
    base_slug := 'project';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(base_slug));

  candidate := base_slug;
  if exists (
    select 1
    from public.projects
    where slug = candidate
      and id is distinct from new.id
  ) then
    new.id := coalesce(new.id, pg_catalog.gen_random_uuid());
    candidate := base_slug || '-' || pg_catalog.replace(new.id::text, '-', '');
  end if;

  suffix := 2;
  while exists (
    select 1
    from public.projects
    where slug = candidate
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

do $migration$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.projects'::regclass
      and tgname = 'project_builder_set_slug'
      and not tgisinternal
  ) then
    create trigger project_builder_set_slug
      before insert or update on public.projects
      for each row execute function public.set_project_slug();
  end if;
end
$migration$;

create table if not exists public.project_blocks (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  type text not null check (
    type in (
      'text',
      'image',
      'gallery',
      'video',
      'specifications',
      'document',
      'highlight',
      'divider'
    )
  ),
  content jsonb not null default '{}'::jsonb
    check (pg_catalog.jsonb_typeof(content) = 'object'),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_blocks_project_order_idx
  on public.project_blocks (project_id, sort_order);

do $migration$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.project_blocks'::regclass
      and tgfoid = 'public.set_updated_at()'::regprocedure
      and not tgisinternal
  ) then
    create trigger project_blocks_set_updated_at
      before update on public.project_blocks
      for each row execute function public.set_updated_at();
  end if;
end
$migration$;

alter table public.project_blocks enable row level security;
revoke all on public.project_blocks from anon, authenticated;
grant select on public.project_blocks to anon, authenticated;
grant insert, update, delete on public.project_blocks to authenticated;
grant all on public.project_blocks to service_role;

do $migration$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_blocks'
      and policyname = 'Published project blocks are public'
  ) then
    create policy "Published project blocks are public"
      on public.project_blocks for select to anon, authenticated
      using (
        exists (
          select 1
          from public.projects
          where projects.id = project_blocks.project_id
            and projects.status = 'published'
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_blocks'
      and policyname = 'Portfolio admins manage project blocks'
  ) then
    create policy "Portfolio admins manage project blocks"
      on public.project_blocks for all to authenticated
      using (public.is_portfolio_admin())
      with check (public.is_portfolio_admin());
  end if;
end
$migration$;

revoke execute on function public.set_project_slug() from public, anon, authenticated;
