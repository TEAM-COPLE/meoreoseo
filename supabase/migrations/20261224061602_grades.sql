-- 성적 정리 (중학생·고등학생 내신, 대학생 학점)
--
-- 1) grade_courses: 과목 하나의 성적
--    level     : 'middle'(중학교) / 'high'(고등학교) / 'college'(대학교)
--    semester  : 학기 이름. 중·고등학교는 '1학년 1학기'처럼 정해져 있고, 대학교는 '2026년 2학기'처럼 자유롭게 적는다.
--    kind      : 'general'(보통 과목) / 'major'(대학 전공) / 'arts'(중학교 체육·예술)
--    credits   : 학점(단위) 수. 중학교 평균에는 쓰지 않는다.
--    grade     : 중학교 A~E, 고등학교 1~5등급(등급이 없는 과목은 A~E), 대학교 A+~F. P 는 이수. 비어 있으면 아직 안 적은 것
--    score     : 원점수 (적고 싶을 때만)
--    source_id : 시간표나 예전 학점 계산기에서 가져온 과목이면 그 과목의 id
-- 2) grade_settings: 마지막으로 고른 학생 구분과 대학교 학점 만점 (사람마다 한 줄)
--    학생 구분은 "어느 화면을 보여 줄지"만 정한다. 바꿔도 grade_courses 의 기록은 지워지지 않는다.

create table public.grade_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  level text not null check (level in ('middle', 'high', 'college')),
  semester text not null check (char_length(semester) between 1 and 40),
  name text not null check (char_length(name) between 1 and 60),
  kind text not null default 'general',
  credits numeric(3, 1) not null default 1 check (credits between 0 and 12),
  grade text,
  score numeric(4, 1) check (score is null or score between 0 and 100),
  source_id text check (source_id is null or char_length(source_id) <= 80),
  created_at timestamptz not null default now(),
  constraint grade_courses_semester_rule check (
    level = 'college' or semester ~ '^[1-3]학년 [12]학기$'
  ),
  constraint grade_courses_kind_rule check (
    kind = 'general'
    or (kind = 'major' and level = 'college')
    or (kind = 'arts' and level = 'middle')
  ),
  constraint grade_courses_grade_rule check (
    grade is null
    or (level = 'middle' and kind = 'general' and grade in ('A', 'B', 'C', 'D', 'E', 'P'))
    or (level = 'middle' and kind = 'arts' and grade in ('A', 'B', 'C', 'P'))
    or (level = 'high' and grade in ('1', '2', '3', '4', '5', 'A', 'B', 'C', 'D', 'E', 'P'))
    or (level = 'college' and grade in (
      'A+', 'A0', 'A-', 'B+', 'B0', 'B-', 'C+', 'C0', 'C-', 'D+', 'D0', 'D-', 'F', 'P', 'NP'
    ))
  )
);
create index grade_courses_user_idx on public.grade_courses (user_id, created_at);

create table public.grade_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  level text check (level is null or level in ('middle', 'high', 'college')),
  gpa_scale text not null default '4.5' check (gpa_scale in ('4.5', '4.3')),
  updated_at timestamptz not null default now()
);

-- ───────────────────────── 본인 것만 보고 고치기 ─────────────────────────
alter table public.grade_courses enable row level security;
alter table public.grade_settings enable row level security;

create policy "본인 성적만" on public.grade_courses
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 성적 설정만" on public.grade_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.grade_courses, public.grade_settings from anon;
grant select, insert, update, delete on public.grade_courses, public.grade_settings to authenticated;

-- 수정할 때 id, 주인(user_id), 만든 시각(created_at)은 바꿀 수 없다.
create trigger grade_courses_preserve_immutable before update on public.grade_courses
  for each row execute function public.preserve_immutable_fields();
