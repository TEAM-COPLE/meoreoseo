-- 캘린더 일정(events)에 사용자 지정 RGB(#RRGGBB) 색상 컬럼을 추가한다.
alter table public.events
  add column if not exists color text
  check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');
