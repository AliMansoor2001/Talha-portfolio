
-- Add the original session creation timestamp to Supabase access tokens.
-- This timestamp remains stable when access tokens are refreshed.

create or replace function public.admin_session_auth_time_hook(event jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_session_id uuid;
  v_user_id uuid;
  v_claim_user_id uuid;
  v_auth_time bigint;
  v_claims jsonb;
begin
  if pg_catalog.jsonb_typeof(event) is distinct from 'object' then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 500,
        'message', 'Authentication session timestamp could not be verified'
      )
    );
  end if;

  v_claims := event -> 'claims';

  if pg_catalog.jsonb_typeof(v_claims) is distinct from 'object' then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 500,
        'message', 'Authentication session timestamp could not be verified'
      )
    );
  end if;

  begin
    v_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
    v_user_id := nullif(event ->> 'user_id', '')::uuid;
    v_claim_user_id := nullif(v_claims ->> 'sub', '')::uuid;
  exception when invalid_text_representation then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 500,
        'message', 'Authentication session timestamp could not be verified'
      )
    );
  end;

  if v_session_id is null
    or v_user_id is null
    or v_claim_user_id is distinct from v_user_id
  then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 500,
        'message', 'Authentication session timestamp could not be verified'
      )
    );
  end if;

  select pg_catalog.floor(
    pg_catalog.date_part('epoch', s.created_at)
  )::bigint
  into v_auth_time
  from auth.sessions as s
  where s.id = v_session_id
    and s.user_id = v_user_id
    and s.created_at is not null;

  if v_auth_time is null or v_auth_time <= 0 then
    return pg_catalog.jsonb_build_object(
      'error',
      pg_catalog.jsonb_build_object(
        'http_code', 500,
        'message', 'Authentication session timestamp could not be verified'
      )
    );
  end if;

  v_claims := pg_catalog.jsonb_set(
    v_claims,
    '{auth_time}',
    pg_catalog.to_jsonb(v_auth_time),
    true
  );

  return pg_catalog.jsonb_build_object('claims', v_claims);
end;
$function$;

-- Allow Supabase Auth to access the required schemas.
grant usage on schema public to supabase_auth_admin;
grant usage on schema auth to supabase_auth_admin;

-- Grant only the required session-column permissions.
grant select (id, user_id, created_at)
on table auth.sessions
to supabase_auth_admin;

-- Allow only the Auth role to read session rows through RLS.
create policy "Allow supabase auth admin to read sessions"
on auth.sessions
for select
to supabase_auth_admin
using (true);

-- Allow Supabase Auth to execute the hook.
grant execute
on function public.admin_session_auth_time_hook(jsonb)
to supabase_auth_admin;

-- Prevent public API roles from executing the hook.
revoke all
on function public.admin_session_auth_time_hook(jsonb)
from public, anon, authenticated;
