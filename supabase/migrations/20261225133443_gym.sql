-- 헬스(근력 운동)를 종목·세트까지 자세히 기록하기
--
-- 1) gym_routines : 내 운동 루틴. 예: "가슴 하는 날". 종목마다 목표 세트를 적어 둔다.
--    folder    : 루틴을 묶는 이름. 예: "4분할" (안 묶으면 null)
--    weekdays  : 이 루틴을 하는 요일 (0=일 … 6=토). 비어 있으면 요일을 정하지 않은 것
-- 2) workouts 에 칸 추가 : 헬스장에서 한 번 운동한 것 전체를 한 줄로 남긴다.
--    exercises : 그날 한 종목과 세트 목록. 헬스 기록이 아니면 null
--      예: [{"exercise": "bench-press", "name": "벤치프레스",
--            "sets": [{"kind": "warmup", "weight": 40, "reps": 10}, {"weight": 60, "reps": 8, "rpe": 8}]}]
--      무게는 항상 kg, 시간은 초, 거리는 km 로 남긴다. lb 로 보는 사람에게는 앱이 바꿔서 보여 준다.
--      종목 이름표(exercise)는 앱의 src/lib/gym-exercises.ts 에 있다. 직접 만든 종목은 'custom:<gym_exercises.id>'
--    started_at, ended_at : 운동을 시작하고 끝낸 시각 (지난 운동을 나중에 적었으면 null)
--    routine_id : 어떤 루틴으로 한 운동인지. 루틴을 지워도 운동 기록은 남고 연결만 끊긴다.
-- 3) gym_exercises : 목록에 없어서 직접 만든 종목
-- 4) gym_settings  : 헬스 설정(즐겨찾기, 휴식 시간, 종목별 단위·메모 등). 한 사람에 한 줄
-- 5) body_logs     : 날짜별 몸무게·체지방률·골격근량. 하루에 한 줄

-- ───────────────────────── 루틴 ─────────────────────────
create table public.gym_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  folder text check (folder is null or char_length(folder) between 1 and 30),
  weekdays smallint[] not null default '{}' check (
    cardinality(weekdays) <= 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  -- 목록(배열)이 아닌 값이 들어오면 길이를 재다가 오류가 나므로, 배열인지 먼저 확인한다.
  exercises jsonb not null default '[]'::jsonb check (
    case when jsonb_typeof(exercises) = 'array'
      then jsonb_array_length(exercises) <= 40 and octet_length(exercises::text) <= 65536
      else false
    end
  ),
  memo text check (memo is null or char_length(memo) <= 500),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 운동 기록이 "같은 사람의 루틴"만 가리킬 수 있게 하는 데 쓴다.
  unique (id, user_id)
);
create index gym_routines_user_idx on public.gym_routines (user_id, sort, created_at);

-- ───────────────────────── 운동 기록에 칸 추가 ─────────────────────────
alter table public.workouts
  add column exercises jsonb,
  add column started_at timestamptz,
  add column ended_at timestamptz,
  add column routine_id uuid,
  add constraint workouts_exercises_check check (
    exercises is null
    or case when jsonb_typeof(exercises) = 'array'
      then jsonb_array_length(exercises) between 1 and 40 and octet_length(exercises::text) <= 65536
      else false
    end
  ),
  add constraint workouts_time_order_check check (
    started_at is null or ended_at is null or ended_at >= started_at
  ),
  add constraint workouts_routine_fkey foreign key (routine_id, user_id)
    references public.gym_routines (id, user_id) on delete set null (routine_id);
create index workouts_routine_idx on public.workouts (routine_id, user_id)
  where routine_id is not null;

-- ───────────────────────── 직접 만든 종목 ─────────────────────────
create table public.gym_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- 주로 쓰는 근육과 함께 쓰는 근육. 이름표는 앱의 src/lib/gym-exercises.ts 에 있다.
  muscle text not null check (char_length(muscle) between 1 and 30),
  secondary text[] not null default '{}' check (
    cardinality(secondary) <= 10 and octet_length(array_to_string(secondary, ',')) <= 300
  ),
  equipment text not null check (char_length(equipment) between 1 and 30),
  -- 무엇을 적는 종목인지 (무게×횟수, 횟수만, 시간 등)
  tracking text not null check (
    tracking in ('weight', 'bodyweight', 'assisted', 'reps', 'time', 'weight-time', 'cardio', 'carry')
  ),
  memo text check (memo is null or char_length(memo) <= 500),
  created_at timestamptz not null default now()
);
create index gym_exercises_user_idx on public.gym_exercises (user_id, created_at);

-- ───────────────────────── 헬스 설정 ─────────────────────────
create table public.gym_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb check (
    jsonb_typeof(prefs) = 'object' and octet_length(prefs::text) <= 65536
  ),
  updated_at timestamptz not null default now()
);

-- ───────────────────────── 몸 기록 ─────────────────────────
create table public.body_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5, 1) check (weight_kg between 20 and 400),
  fat_percent numeric(4, 1) check (fat_percent between 1 and 80),
  muscle_kg numeric(4, 1) check (muscle_kg between 5 and 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date),
  -- 셋 다 비어 있는 줄은 만들지 않는다.
  check (num_nonnulls(weight_kg, fat_percent, muscle_kg) > 0)
);

-- ───────────────────────── 본인 것만 보고 고치기 ─────────────────────────
alter table public.gym_routines enable row level security;
alter table public.gym_exercises enable row level security;
alter table public.gym_settings enable row level security;
alter table public.body_logs enable row level security;

create policy "본인 헬스 루틴만" on public.gym_routines
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 헬스 종목만" on public.gym_exercises
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 헬스 설정만" on public.gym_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 몸 기록만" on public.body_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.gym_routines, public.gym_exercises, public.gym_settings, public.body_logs
  from anon, authenticated;
grant select, insert, update, delete on public.gym_routines, public.gym_exercises,
  public.gym_settings, public.body_logs to authenticated;

-- 수정할 때 id, 주인(user_id), 만든 시각(created_at)은 바꿀 수 없다.
create trigger gym_routines_preserve_immutable before update on public.gym_routines
  for each row execute function public.preserve_immutable_fields();
create trigger gym_exercises_preserve_immutable before update on public.gym_exercises
  for each row execute function public.preserve_immutable_fields();
create trigger body_logs_preserve_immutable before update on public.body_logs
  for each row execute function public.preserve_immutable_fields();
