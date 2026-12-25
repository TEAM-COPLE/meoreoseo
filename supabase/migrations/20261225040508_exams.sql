-- 시험·과제 D-day
--
-- exams: 시험이나 과제 한 건
--    kind       : 'exam'(시험) / 'assignment'(과제)
--    subject_id : 연결한 공부 과목(study_subjects). 과목을 지우면 시험은 남고 연결만 풀린다.
--    due_date   : 시험 보는 날 또는 과제 마감일. 화면의 D-day 는 앱이 이 날짜로 계산한다.
--    due_time   : 시작·마감 시각 (적고 싶을 때만)
--    memo       : 시험 범위나 과제 내용
--    done       : 끝냈으면 true. 지난 목록으로 옮겨지고 알림이 멈춘다.

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'exam' check (kind in ('exam', 'assignment')),
  title text not null check (char_length(title) between 1 and 60),
  subject_id uuid,
  due_date date not null,
  due_time time,
  memo text check (memo is null or char_length(memo) <= 1000),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  -- 다른 사람의 과목은 연결할 수 없게, 과목의 주인까지 함께 확인한다.
  constraint exams_subject_id_user_id_fkey
    foreign key (subject_id, user_id)
    references public.study_subjects (id, user_id)
    on delete set null (subject_id)
);
create index exams_user_date_idx on public.exams (user_id, due_date);
create index exams_user_subject_idx on public.exams (user_id, subject_id)
  where subject_id is not null;

-- ───────────────────────── 본인 것만 보고 고치기 ─────────────────────────
alter table public.exams enable row level security;

create policy "본인 시험만" on public.exams
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.exams from anon;
grant select, insert, update, delete on public.exams to authenticated;

-- 수정할 때 id, 주인(user_id), 만든 시각(created_at)은 바꿀 수 없다.
create trigger exams_preserve_immutable before update on public.exams
  for each row execute function public.preserve_immutable_fields();
