-- 운동 기록과 신체 정보
--
-- 1) workouts: 운동 한 건. 예: 벤치프레스 60kg×10회 3세트, 러닝 30분 5km, 배드민턴 60분
--    category  : 'strength'(근력) · 'cardio'(유산소) · 'sports'(스포츠) · 'other'(기타)
--    activity  : 운동 종류의 이름표(예: 'running'). 목록은 앱의 src/lib/workouts.ts 에 있다. 직접 쓴 운동은 'custom'
--    sets      : 근력 운동의 세트 목록. 예: [{"weight": 60, "reps": 10}] (맨몸 운동은 weight 가 null)
--    weight_kg : 기록할 때의 몸무게. 나중에 몸무게가 바뀌어도 예전 기록의 칼로리가 달라지지 않게 함께 남긴다.
--    calories  : 워치 등에서 본 값을 직접 적었을 때만 채운다. 비어 있으면 앱이 계산해서 보여 준다.
-- 2) body_profiles: 기초대사량 계산에 쓰는 신체 정보(선택 입력). 한 사람에 한 줄.
--    나중에 식단 기능을 만들 때 "하루에 쓰는 칼로리"를 여기서 이어서 계산한다.

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_date date not null,
  category text not null check (category in ('strength', 'cardio', 'sports', 'other')),
  activity text not null check (char_length(activity) between 1 and 40),
  title text not null check (char_length(title) between 1 and 60),
  intensity text not null default 'moderate' check (intensity in ('light', 'moderate', 'vigorous')),
  duration_minutes integer check (duration_minutes between 1 and 1440),
  distance_km numeric(6, 2) check (distance_km > 0 and distance_km <= 1000),
  -- 목록(배열)이 아닌 값이 들어오면 길이를 재다가 오류가 나므로, 배열인지 먼저 확인한다.
  sets jsonb not null default '[]'::jsonb check (
    case when jsonb_typeof(sets) = 'array' then jsonb_array_length(sets) <= 30 else false end
  ),
  weight_kg numeric(5, 1) check (weight_kg between 20 and 400),
  calories integer check (calories between 0 and 20000),
  memo text check (memo is null or char_length(memo) <= 500),
  created_at timestamptz not null default now()
);
create index workouts_user_date_idx on public.workouts (user_id, workout_date);

create table public.body_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- 고르지 않으면 null. 그때는 남녀 계산식의 가운데 값을 쓴다.
  sex text check (sex in ('male', 'female')),
  birth_year smallint not null check (birth_year between 1900 and 2100),
  height_cm numeric(4, 1) not null check (height_cm between 80 and 250),
  weight_kg numeric(5, 1) not null check (weight_kg between 20 and 400),
  -- 운동을 뺀 평소 활동량
  activity_level text not null default 'low' check (activity_level in ('low', 'medium', 'high')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────────────────── 본인 것만 보고 고치기 ─────────────────────────
alter table public.workouts enable row level security;
alter table public.body_profiles enable row level security;

create policy "본인 운동 기록만" on public.workouts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 신체 정보만" on public.body_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.workouts, public.body_profiles from anon;
grant select, insert, update, delete on public.workouts, public.body_profiles to authenticated;

-- 수정할 때 id, 주인(user_id), 만든 시각(created_at)은 바꿀 수 없다.
create trigger workouts_preserve_immutable before update on public.workouts
  for each row execute function public.preserve_immutable_fields();
