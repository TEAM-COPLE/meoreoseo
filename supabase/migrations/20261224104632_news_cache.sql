-- 마지막으로 받아 온 뉴스를 한 줄만 저장해 둔다 (서버 함수 news 가 쓴다).
-- 구글 뉴스가 서버의 요청을 잠시 거절해도(503, 429) 저장해 둔 뉴스를 보여 주기 위해서다.
create table if not exists public.news_cache (
  id smallint primary key default 1 check (id = 1),
  -- 앱에 돌려줄 내용 그대로: { items, fetchedAt }
  body jsonb not null,
  -- 구글 뉴스에 마지막으로 물어본 시각 (실패한 때도 적는다)
  checked_at timestamptz not null default now()
);

-- 서버 함수만 읽고 쓴다. 규칙(policy)이 없으므로 앱에서는 접근할 수 없다.
alter table public.news_cache enable row level security;
revoke all on public.news_cache from anon, authenticated;
grant select, insert, update on public.news_cache to service_role;
