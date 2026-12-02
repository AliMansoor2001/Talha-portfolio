create extension if not exists pgtap with schema extensions;

begin;
select no_plan();

select has_table('public', 'profiles');
select has_table('public', 'experiences');
select has_table('public', 'skills');
select has_table('public', 'skill_categories');
select has_table('public', 'certificates');
select has_table('public', 'projects');
select has_table('public', 'project_blocks');
select has_table('public', 'project_media');
select has_table('public', 'contact_submissions');
select has_table('public', 'site_settings');
select has_table('public', 'contact_rate_limits');

select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'profiles RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.experiences'::regclass), 'experiences RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.skills'::regclass), 'skills RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.skill_categories'::regclass), 'skill categories RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.certificates'::regclass), 'certificates RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.projects'::regclass), 'projects RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.project_blocks'::regclass), 'project blocks RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.project_media'::regclass), 'project media RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.contact_submissions'::regclass), 'contact submissions RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.site_settings'::regclass), 'site settings RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.contact_rate_limits'::regclass), 'contact rate limits RLS enabled');

select has_policy('public', 'profiles', 'Users read their own profile');
select has_policy('public', 'experiences', 'Published experience is public');
select has_policy('public', 'experiences', 'Portfolio admins manage experience');
select has_policy('public', 'skills', 'Published skills are public');
select has_policy('public', 'skills', 'Portfolio admins manage skills');
select has_policy('public', 'skill_categories', 'Skill categories are public');
select has_policy('public', 'skill_categories', 'Portfolio admins manage skill categories');
select has_policy('public', 'certificates', 'Published certificates are public');
select has_policy('public', 'certificates', 'Portfolio admins manage certificates');
select has_policy('public', 'projects', 'Published projects are public');
select has_policy('public', 'projects', 'Portfolio admins manage projects');
select has_policy('public', 'project_blocks', 'Published project blocks are public');
select has_policy('public', 'project_blocks', 'Portfolio admins manage project blocks');
select has_policy('public', 'project_media', 'Media for published projects is public');
select has_policy('public', 'project_media', 'Portfolio admins manage project media');
select has_policy('public', 'contact_submissions', 'Portfolio admins manage contact submissions');
select has_policy('public', 'site_settings', 'Portfolio admins manage site settings');
select has_policy('storage', 'objects', 'Portfolio admins read project media objects');
select has_policy('storage', 'objects', 'Portfolio admins upload project media objects');
select has_policy('storage', 'objects', 'Portfolio admins update project media objects');
select has_policy('storage', 'objects', 'Portfolio admins delete project media objects');
select has_policy('storage', 'objects', 'Portfolio admins read certificate objects');
select has_policy('storage', 'objects', 'Portfolio admins upload certificate objects');
select has_policy('storage', 'objects', 'Portfolio admins update certificate objects');
select has_policy('storage', 'objects', 'Portfolio admins delete certificate objects');
select has_policy('storage', 'objects', 'Portfolio admins read resume objects');
select has_policy('storage', 'objects', 'Portfolio admins upload resume objects');
select has_policy('storage', 'objects', 'Portfolio admins update resume objects');
select has_policy('storage', 'objects', 'Portfolio admins delete resume objects');

insert into public.skill_categories (id, name)
values ('10000000-0000-4000-8000-000000000001', 'RLS test category');

insert into public.experiences (
  id, company_name, job_title, start_date, is_current, description, status
) values
  ('10000000-0000-4000-8000-000000000002', 'RLS test', 'Published role', '2020-01-01', false, 'Published fixture for RLS testing.', 'published'),
  ('10000000-0000-4000-8000-000000000003', 'RLS test', 'Draft role', '2021-01-01', false, 'Draft fixture for RLS testing.', 'draft');

insert into public.skills (
  id, category_id, name, status
) values
  ('10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Published skill', 'published'),
  ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Draft skill', 'draft');

insert into public.certificates (id, title, issuer, status)
values
  ('10000000-0000-4000-8000-000000000006', 'Published certificate', 'RLS test', 'published'),
  ('10000000-0000-4000-8000-000000000007', 'Draft certificate', 'RLS test', 'draft');

insert into public.projects (id, title, description, status)
values
  ('10000000-0000-4000-8000-000000000008', 'Published project', 'Published project fixture for RLS testing.', 'published'),
  ('10000000-0000-4000-8000-000000000009', 'Draft project', 'Draft project fixture for RLS testing.', 'draft'),
  ('10000000-0000-4000-8000-000000000016', 'Published project', 'Duplicate-title fixture for slug testing.', 'draft');

select ok(
  (select slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' from public.projects where id = '10000000-0000-4000-8000-000000000008'),
  'existing-style project inserts receive a URL-safe slug'
);
select is(
  (select count(distinct slug) from public.projects where title = 'Published project'),
  2::bigint,
  'projects with duplicate titles receive unique slugs'
);

insert into public.project_blocks (id, project_id, type, content, sort_order)
values
  ('10000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000008', 'text', '{"body":"Published block fixture."}', 0),
  ('10000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000009', 'text', '{"body":"Draft block fixture."}', 0);

insert into public.project_media (
  id, project_id, media_type, file_path, file_name, mime_type
) values
  ('10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000008', 'image', 'projects/10000000-0000-4000-8000-000000000008/test.jpg', 'test.jpg', 'image/jpeg'),
  ('10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000009', 'image', 'projects/10000000-0000-4000-8000-000000000009/test.jpg', 'test.jpg', 'image/jpeg');

insert into public.contact_submissions (
  id, full_name, email, subject, message, idempotency_key, ip_hash
) values (
  '10000000-0000-4000-8000-000000000012',
  'RLS test visitor',
  'visitor@example.invalid',
  'RLS test',
  'Private contact submission fixture.',
  '10000000-0000-4000-8000-000000000013',
  'rls-test-ip-hash'
);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '00000000-0000-0000-0000-000000000000',
    '20000000-0000-4000-8000-000000000001',
    'authenticated', 'authenticated', 'rls-user@example.invalid',
    crypt('temporary-test-password', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '20000000-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'rls-admin@example.invalid',
    crypt('temporary-test-password', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"],"role":"portfolio_admin"}'::jsonb, '{}'::jsonb, now(), now()
  );

update public.profiles set role = 'admin'
where id = '20000000-0000-4000-8000-000000000002';

set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon","app_metadata":{}}', true); end $$;
select is((select count(*) from public.experiences where status = 'published'), 1::bigint, 'anon reads published experience');
select is((select count(*) from public.experiences where status = 'draft'), 0::bigint, 'anon cannot read drafts');
select is((select count(*) from public.skills where status = 'published'), 1::bigint, 'anon reads published skills');
select is((select count(*) from public.skills where status = 'draft'), 0::bigint, 'anon cannot read draft skills');
select is((select count(*) from public.skill_categories), 1::bigint, 'anon reads categories with published skills');
select is((select count(*) from public.certificates where status = 'published'), 1::bigint, 'anon reads published certificates');
select is((select count(*) from public.projects where status = 'published'), 1::bigint, 'anon reads published projects');
select is((select count(*) from public.project_blocks), 1::bigint, 'anon reads blocks for published projects only');
select is((select count(*) from public.project_media), 1::bigint, 'anon reads media for published projects only');
select throws_ok('select * from public.contact_submissions', '42501', null, 'anon cannot read contact submissions');
select throws_ok('select * from public.site_settings', '42501', null, 'anon cannot read private site settings');
select throws_ok(
  $$insert into public.experiences (company_name, job_title, start_date, description) values ('Visitor', 'Role', '2020-01-01', 'Unauthorized write attempt.')$$,
  '42501', null, 'anon cannot write professional content'
);
select ok(
  not has_table_privilege('anon', 'public.skills', 'insert')
  and not has_table_privilege('anon', 'public.skills', 'update')
  and not has_table_privilege('anon', 'public.skills', 'delete'),
  'anon has no write grants on skills'
);
select ok(
  not has_table_privilege('anon', 'public.skill_categories', 'insert')
  and not has_table_privilege('anon', 'public.skill_categories', 'update')
  and not has_table_privilege('anon', 'public.skill_categories', 'delete'),
  'anon has no write grants on skill categories'
);
select ok(
  not has_table_privilege('anon', 'public.certificates', 'insert')
  and not has_table_privilege('anon', 'public.certificates', 'update')
  and not has_table_privilege('anon', 'public.certificates', 'delete'),
  'anon has no write grants on certificates'
);
select ok(
  not has_table_privilege('anon', 'public.projects', 'insert')
  and not has_table_privilege('anon', 'public.projects', 'update')
  and not has_table_privilege('anon', 'public.projects', 'delete'),
  'anon has no write grants on projects'
);
select ok(
  not has_table_privilege('anon', 'public.project_media', 'insert')
  and not has_table_privilege('anon', 'public.project_media', 'update')
  and not has_table_privilege('anon', 'public.project_media', 'delete'),
  'anon has no write grants on project media'
);
select throws_ok(
  $$insert into public.contact_submissions (full_name, email, subject, message, idempotency_key, ip_hash) values ('Visitor', 'visitor@example.invalid', 'Subject', 'Visitor write attempt to private messages.', gen_random_uuid(), 'test')$$,
  '42501', null, 'anon must use the protected contact endpoint'
);
reset role;

do $$ begin
  perform set_config(
    'request.jwt.claims',
    '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{}}',
    true
  );
  perform set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
end $$;
set local role authenticated;
select is((select count(*) from public.experiences where status = 'published'), 1::bigint, 'regular authenticated users read published experience');
select is((select count(*) from public.experiences where status = 'draft'), 0::bigint, 'regular authenticated users cannot read drafts');
select is((select count(*) from public.skills where status = 'published'), 1::bigint, 'regular authenticated users read published skills');
select is((select count(*) from public.skills where status = 'draft'), 0::bigint, 'regular authenticated users cannot read draft skills');
select is((select count(*) from public.certificates where status = 'published'), 1::bigint, 'regular authenticated users read published certificates');
select is((select count(*) from public.projects where status = 'published'), 1::bigint, 'regular authenticated users read published projects');
select is((select count(*) from public.project_blocks), 1::bigint, 'regular authenticated users read blocks for published projects only');
select is((select count(*) from public.project_media), 1::bigint, 'regular authenticated users read media for published projects only');
select is((select count(*) from public.profiles), 1::bigint, 'regular authenticated users read their own profile only');
select is((select count(*) from public.site_settings), 0::bigint, 'regular authenticated users cannot read site settings');
select throws_ok(
  $$insert into public.experiences (company_name, job_title, start_date, description) values ('Visitor', 'Role', '2020-01-01', 'Unauthorized write attempt.')$$,
  '42501', null, 'regular authenticated users cannot write professional content'
);
select throws_ok(
  $$insert into public.skill_categories (name) values ('Unauthorized category')$$,
  '42501', null, 'regular authenticated users cannot write skill categories'
);
select throws_ok(
  $$insert into public.skills (category_id, name) values ('10000000-0000-4000-8000-000000000001', 'Unauthorized skill')$$,
  '42501', null, 'regular authenticated users cannot write skills'
);
select throws_ok(
  $$insert into public.certificates (title, issuer) values ('Unauthorized certificate', 'Test')$$,
  '42501', null, 'regular authenticated users cannot write certificates'
);
select throws_ok(
  $$insert into public.projects (title, description) values ('Unauthorized project', 'Unauthorized write attempt.')$$,
  '42501', null, 'regular authenticated users cannot write projects'
);
select throws_ok(
  $$insert into public.project_blocks (project_id, type, content) values ('10000000-0000-4000-8000-000000000008', 'text', '{"body":"Unauthorized write attempt."}')$$,
  '42501', null, 'regular authenticated users cannot write project blocks'
);
select throws_ok(
  $$insert into public.project_media (project_id, media_type, file_path, file_name, mime_type) values ('10000000-0000-4000-8000-000000000008', 'image', 'projects/10000000-0000-4000-8000-000000000008/unauthorized.jpg', 'unauthorized.jpg', 'image/jpeg')$$,
  '42501', null, 'regular authenticated users cannot write project media'
);
select throws_ok(
  $$insert into public.contact_submissions (full_name, email, subject, message, idempotency_key, ip_hash) values ('Visitor', 'visitor@example.invalid', 'Subject', 'Authenticated write attempt to private messages.', gen_random_uuid(), 'test')$$,
  '42501', null, 'regular authenticated users cannot write contact submissions'
);
reset role;

do $$ begin
  perform set_config(
    'request.jwt.claims',
    '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"portfolio_admin"}}',
    true
  );
  perform set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
end $$;
set local role authenticated;
select ok(public.is_portfolio_admin(), 'administrator claim and profile role are both required');
select is((select count(*) from public.experiences where status = 'draft'), 1::bigint, 'administrator reads draft professional content');
select is((select count(*) from public.contact_submissions), 1::bigint, 'administrator reads private contact submissions');
select is((select count(*) from public.site_settings), 1::bigint, 'administrator reads site settings');
select lives_ok(
  $$insert into public.experiences (company_name, job_title, start_date, description, status) values ('RLS admin', 'Admin-created role', '2022-01-01', 'Administrator write fixture.', 'draft')$$,
  'administrator can write professional content'
);
select lives_ok(
  $$insert into public.project_blocks (project_id, type, content, sort_order) values ('10000000-0000-4000-8000-000000000008', 'highlight', '{"body":"Administrator block fixture."}', 1)$$,
  'administrator can write project blocks'
);
select lives_ok(
  $$update public.contact_submissions set is_read = true where id = '10000000-0000-4000-8000-000000000012'$$,
  'administrator can mark a contact submission read'
);
select lives_ok(
  $$update public.site_settings set site_title = 'RLS test title' where id = 'site'$$,
  'administrator can update website settings'
);

select * from finish();
rollback;
