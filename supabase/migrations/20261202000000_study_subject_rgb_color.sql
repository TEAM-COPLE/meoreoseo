-- 공부 과목(study_subjects)의 color 컬럼에 사용자 지정 RGB(#RRGGBB) 색상을 허용한다.
alter table public.study_subjects
  drop constraint if exists study_subjects_color_check;

alter table public.study_subjects
  add constraint study_subjects_color_check
  check (
    color in ('red','orange','yellow','green','teal','blue','indigo','purple','pink','gray')
    or color ~ '^#[0-9A-Fa-f]{6}$'
  );
