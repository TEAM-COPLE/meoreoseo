-- 태그(tags)의 color 컬럼에 사용자 지정 RGB(#RRGGBB) 색상을 허용한다.
alter table public.tags
  drop constraint if exists tags_color_check;

alter table public.tags
  add constraint tags_color_check
  check (
    color in ('red','orange','yellow','green','teal','blue','indigo','purple','pink','gray')
    or color ~ '^#[0-9A-Fa-f]{6}$'
  );
