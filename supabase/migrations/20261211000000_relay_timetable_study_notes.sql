-- v1.1.0: 과목 릴레이 코스, 대학교 시간표, 시간표 연동 공부 노트 + 초압축 이미지 스토리지
--
-- Supabase 무료 플랜(500MB) 보호를 위해 study-note-images 버킷은
-- 파일당 최대 256KB(WebP/JPEG)로 제한하고, 본인 폴더(user_id/*)만 접근 가능하도록 RLS를 적용한다.

-- ───────────────────────── 1) 과목 릴레이 코스 ─────────────────────────
create table if not exists public.study_relay_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  steps jsonb not null default '[]'::jsonb,
  auto_advance boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_relay_courses_user_idx
  on public.study_relay_courses (user_id, updated_at desc);

alter table public.study_relay_courses enable row level security;

create policy "study_relay_courses_owner_all"
  on public.study_relay_courses
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ───────────────────────── 2) 대학교 시간표 학기 ─────────────────────────
create table if not exists public.timetable_semesters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  is_active boolean not null default false,
  start_hour integer not null default 9 check (start_hour between 0 and 22),
  end_hour integer not null default 18 check (end_hour between 1 and 24 and end_hour > start_hour),
  show_weekend boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists timetable_semesters_user_idx
  on public.timetable_semesters (user_id, created_at desc);

alter table public.timetable_semesters enable row level security;

create policy "timetable_semesters_owner_all"
  on public.timetable_semesters
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ───────────────────────── 3) 시간표 과목 ─────────────────────────
create table if not exists public.timetable_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  semester_id uuid not null references public.timetable_semesters (id) on delete cascade,
  subject_id uuid,
  name text not null check (char_length(name) between 1 and 60),
  professor text not null default '' check (char_length(professor) <= 40),
  room text not null default '' check (char_length(room) <= 60),
  credits numeric(3,1) not null default 3 check (credits between 0 and 12),
  color text not null default '#4C6EF5',
  slots jsonb not null default '[]'::jsonb,
  memo text not null default '' check (char_length(memo) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.study_subjects (id, user_id)
    on delete set null (subject_id)
);

create index if not exists timetable_courses_semester_idx
  on public.timetable_courses (user_id, semester_id);

alter table public.timetable_courses enable row level security;

create policy "timetable_courses_owner_all"
  on public.timetable_courses
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
