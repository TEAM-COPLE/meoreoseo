-- 대학교 시간표(학기·과목)와 과목 릴레이 코스를 서버에 저장한다.
--
-- 이 파일은 실제 서버에 적용된 적이 없던 20261211000000_relay_timetable_study_notes.sql 을 대신한다.
--
-- 1) 표 이름 끝에 _v2 가 붙은 이유
--    예전 버전 앱은 _v2 가 없는 이름의 표에 학기가 하나라도 있으면, 기기의 시간표를 서버 내용으로 통째로 덮어쓴다.
--    업데이트를 아직 받지 못한 휴대폰의 시간표가 지워지지 않도록, 예전 앱이 모르는 이름을 쓴다.
--    그러니 _v2 가 없는 이름으로는 표를 만들지 않는다.
-- 2) id 가 uuid 가 아니라 글자(text)인 이유
--    휴대폰 앱은 'tt-1766…' 같은 모양의 id 를 만들어 왔다. 성적 기록이 이 id 를 가리키고 있어 바꾸지 않고 그대로 받는다.
--    대신 (user_id, id) 를 함께 열쇠로 써서 다른 사람의 줄과 섞이지 않게 한다.
-- 3) updated_at 은 앱이 적는다. 같은 줄을 두 기기에서 고쳤을 때 더 최근에 고친 쪽을 남기는 데 쓴다.

-- ───────────────────────── 시간표 학기 ─────────────────────────
create table public.timetable_semesters_v2 (
  id text not null check (char_length(id) between 1 and 80),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  is_active boolean not null default false,
  start_hour smallint not null default 9 check (start_hour between 0 and 23),
  end_hour smallint not null default 18 check (end_hour between 1 and 24),
  show_weekend boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  check (end_hour > start_hour)
);

-- ───────────────────────── 시간표 과목 ─────────────────────────
create table public.timetable_courses_v2 (
  id text not null check (char_length(id) between 1 and 80),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  semester_id text not null,
  -- 연결된 공부 타이머 과목 (없으면 null)
  subject_id uuid,
  name text not null check (char_length(name) between 1 and 60),
  professor text not null default '' check (char_length(professor) <= 40),
  room text not null default '' check (char_length(room) <= 60),
  credits numeric(3, 1) not null default 3 check (credits between 0 and 12),
  color text not null default '#4C6EF5' check (char_length(color) <= 20),
  -- 수업 시간 목록. 예: [{"day": 0, "startMin": 540, "endMin": 630}] (day 0=월, 분은 0시 기준)
  slots jsonb not null default '[]'::jsonb check (jsonb_typeof(slots) = 'array'),
  memo text not null default '' check (char_length(memo) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  -- 학기를 지우면 그 학기의 과목도 함께 지운다.
  foreign key (user_id, semester_id)
    references public.timetable_semesters_v2 (user_id, id) on delete cascade,
  -- 공부 타이머 과목을 지우면 시간표 과목은 남기고 연결만 끊는다.
  foreign key (subject_id, user_id)
    references public.study_subjects (id, user_id) on delete set null (subject_id)
);
create index timetable_courses_v2_semester_idx
  on public.timetable_courses_v2 (user_id, semester_id);
create index timetable_courses_v2_subject_idx
  on public.timetable_courses_v2 (subject_id, user_id) where subject_id is not null;

-- ───────────────────────── 과목 릴레이 코스 ─────────────────────────
create table public.study_relay_courses_v2 (
  id text not null check (char_length(id) between 1 and 80),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  auto_advance boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ───────────────────────── 본인 것만 보고 고치기 ─────────────────────────
alter table public.timetable_semesters_v2 enable row level security;
alter table public.timetable_courses_v2 enable row level security;
alter table public.study_relay_courses_v2 enable row level security;

create policy "본인 시간표 학기만" on public.timetable_semesters_v2
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 시간표 과목만" on public.timetable_courses_v2
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 릴레이 코스만" on public.study_relay_courses_v2
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.timetable_semesters_v2, public.timetable_courses_v2,
  public.study_relay_courses_v2 from anon, authenticated;
grant select, insert, update, delete on public.timetable_semesters_v2,
  public.timetable_courses_v2, public.study_relay_courses_v2 to authenticated;

-- 수정할 때 id, 주인(user_id), 만든 시각(created_at)은 바꿀 수 없다.
create trigger timetable_semesters_v2_preserve_immutable before update on public.timetable_semesters_v2
  for each row execute function public.preserve_immutable_fields();
create trigger timetable_courses_v2_preserve_immutable before update on public.timetable_courses_v2
  for each row execute function public.preserve_immutable_fields();
create trigger study_relay_courses_v2_preserve_immutable before update on public.study_relay_courses_v2
  for each row execute function public.preserve_immutable_fields();
