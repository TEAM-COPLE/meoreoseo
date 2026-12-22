-- 메모와 공부 과목(study_subjects) 간 연동 (태그 방식)
-- 한 메모에 하나의 과목(subject_id)을 연결할 수 있으며, 과목이 삭제되면 메모는 유지되고 연결만 해제된다.

alter table public.notes
  add column if not exists subject_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'notes_subject_id_user_id_fkey'
  ) then
    alter table public.notes
      add constraint notes_subject_id_user_id_fkey
      foreign key (subject_id, user_id)
      references public.study_subjects (id, user_id)
      on delete set null (subject_id);
  end if;
end $$;

create index if not exists notes_user_subject_idx
  on public.notes (user_id, subject_id)
  where subject_id is not null;
