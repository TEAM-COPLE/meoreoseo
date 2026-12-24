-- SECURITY DEFINER 트리거 내부에서는 current_user 가 소유자(postgres)로 바뀌므로
-- current_setting('role', true) = 'authenticated' 로 실제 호출 역할을 판정하고,
-- 트리거 함수의 불필요한 PUBLIC/anon/authenticated EXECUTE 권한을 회수한다.
create or replace function public.events_google_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('role', true) = 'authenticated'
     and old.google_event_id is not null
     and not old.google_readonly then
    insert into public.google_calendar_deletions (user_id, google_event_id, google_calendar_id)
    values (old.user_id, old.google_event_id, old.google_calendar_id);
  end if;
  return old;
end;
$$;

revoke all on function public.events_google_deleted() from public, anon, authenticated;
