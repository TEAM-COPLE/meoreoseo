-- 보안 강화 마이그레이션 v2
-- 1) 스터디 그룹 방장 위임 버그 수정 (study_groups_guard, leave_study_group FOR UPDATE, RLS/kick 멤버십 검증)
-- 2) google_calendar_deletions 직접 INSERT 권한 회수 (events_google_deleted SECURITY DEFINER 전환)
-- 3) study_live.started_at 범위 검증으로 리더보드 조작 차단
-- 4) timetable_courses_v2.slots / study_relay_courses_v2.steps JSONB 크기·길이 제한 추가

-- ───────────────────────── 1. 스터디 그룹 방장 위임 및 권한 검증 ─────────────────────────

create or replace function public.study_groups_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id := old.id;
  new.invite_code := old.invite_code;
  new.created_at := old.created_at;
  if not (
    current_user not in ('authenticated', 'anon')
    and current_setting('app.allow_owner_transfer', true) = '1'
  ) then
    new.owner_id := old.owner_id;
  end if;
  return new;
end;
$$;

drop policy if exists "방장만 그룹 고치기" on public.study_groups;
create policy "방장만 그룹 고치기" on public.study_groups
  for update to authenticated
  using (
    (select auth.uid()) = owner_id
    and public.is_study_group_member(id)
  )
  with check (
    (select auth.uid()) = owner_id
    and public.is_study_group_member(id)
  );

drop policy if exists "방장만 그룹 지우기" on public.study_groups;
create policy "방장만 그룹 지우기" on public.study_groups
  for delete to authenticated
  using (
    (select auth.uid()) = owner_id
    and public.is_study_group_member(id)
  );

create or replace function public.leave_study_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  current_owner uuid;
  next_owner uuid;
begin
  if me is null then raise exception '로그인이 필요합니다.'; end if;

  -- 동시 가입/탈퇴 경쟁 상태(TOCTOU)를 막기 위해 그룹 행을 잠근다.
  select g.owner_id into current_owner
  from public.study_groups g
  where g.id = p_group
  for update;

  if not found then return; end if;

  delete from public.study_group_members m
  where m.group_id = p_group and m.user_id = me;

  if current_owner = me then
    select m.user_id into next_owner
    from public.study_group_members m
    where m.group_id = p_group
    order by m.joined_at
    limit 1;

    if next_owner is null then
      delete from public.study_groups g where g.id = p_group;
    else
      perform set_config('app.allow_owner_transfer', '1', true);
      update public.study_groups g
         set owner_id = next_owner
       where g.id = p_group;
    end if;
  end if;
end;
$$;

create or replace function public.kick_study_group_member(p_group uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception '로그인이 필요합니다.'; end if;
  if not exists (
    select 1
    from public.study_groups g
    join public.study_group_members m
      on m.group_id = g.id and m.user_id = me
    where g.id = p_group and g.owner_id = me
  ) then
    raise exception '방장만 내보낼 수 있어요.';
  end if;
  if p_user = me then raise exception '자기 자신은 내보낼 수 없어요.'; end if;
  delete from public.study_group_members m where m.group_id = p_group and m.user_id = p_user;
end;
$$;

-- 기존 버그로 인해 방장이 이미 탈퇴한 고아 그룹의 방장을 가장 먼저 가입한 남은 멤버로 정리한다.
do $$
declare
  rec record;
  next_owner uuid;
begin
  perform set_config('app.allow_owner_transfer', '1', true);
  for rec in
    select g.id
    from public.study_groups g
    where not exists (
      select 1 from public.study_group_members m
      where m.group_id = g.id and m.user_id = g.owner_id
    )
  loop
    select m.user_id into next_owner
    from public.study_group_members m
    where m.group_id = rec.id
    order by m.joined_at
    limit 1;
    if next_owner is null then
      delete from public.study_groups where id = rec.id;
    else
      update public.study_groups set owner_id = next_owner where id = rec.id;
    end if;
  end loop;
end;
$$;

-- ───────────────────────── 2. google_calendar_deletions 직접 INSERT 차단 ─────────────────────────

drop policy if exists "본인 삭제 요청 적기" on public.google_calendar_deletions;
revoke all on public.google_calendar_deletions from anon, authenticated;

create or replace function public.events_google_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and old.google_event_id is not null and not old.google_readonly then
    insert into public.google_calendar_deletions (user_id, google_event_id, google_calendar_id)
    values (old.user_id, old.google_event_id, old.google_calendar_id);
  end if;
  return old;
end;
$$;

-- ───────────────────────── 3. study_live 시작 시각 위변조 차단 ─────────────────────────

create or replace function public.study_live_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'UPDATE' and new.started_at = old.started_at then
      -- 기존 진행 중 세션의 과목명 등 메타데이터 갱신은 기존 시작 시각을 유지할 때만 허용
      return new;
    end if;
    if new.started_at < now() - interval '10 minutes'
       or new.started_at > now() + interval '2 minutes' then
      raise exception '공부 시작 시각이 올바르지 않습니다.' using errcode = '22007';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists study_live_guard on public.study_live;
create trigger study_live_guard before insert or update on public.study_live
  for each row execute function public.study_live_guard();

-- ───────────────────────── 4. JSONB 배열 크기·바이트 제한 ─────────────────────────

alter table public.timetable_courses_v2
  drop constraint if exists timetable_courses_v2_slots_limit;
alter table public.timetable_courses_v2
  add constraint timetable_courses_v2_slots_limit
  check (
    jsonb_array_length(slots) <= 30
    and octet_length(slots::text) <= 16384
  );

alter table public.study_relay_courses_v2
  drop constraint if exists study_relay_courses_v2_steps_limit;
alter table public.study_relay_courses_v2
  add constraint study_relay_courses_v2_steps_limit
  check (
    jsonb_array_length(steps) <= 50
    and octet_length(steps::text) <= 32768
  );
