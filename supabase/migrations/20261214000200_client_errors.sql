-- 운영에서 난 화면 오류를 남기는 표. 앱의 ErrorBoundary와 전역 오류 처리(src/shared/api/errors.ts)가 한 줄씩 넣습니다.
-- 전에는 오류가 나도 어디에도 남지 않아, 무슨 일이 있었는지 알 수 없었습니다. 볼 때는 Supabase 대시보드의 표에서 봅니다.
create table public.client_errors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  -- 어디서 잡았는지: boundary(화면 오류), window(전역 오류), promise(처리하지 않은 약속 실패)
  source text not null default '' check (char_length(source) <= 20),
  message text not null check (char_length(message) <= 500),
  stack text not null default '' check (char_length(stack) <= 4000),
  url text not null default '' check (char_length(url) <= 300),
  app_version text not null default '' check (char_length(app_version) <= 20),
  user_agent text not null default '' check (char_length(user_agent) <= 300)
);
create index client_errors_created_idx on public.client_errors (created_at desc);

alter table public.client_errors enable row level security;
grant select, insert, delete on public.client_errors to authenticated;
-- 남기기는 로그인한 계정(멤버·게스트) 누구나, 보기와 지우기는 멤버만 합니다.
create policy client_errors_insert on public.client_errors for insert to authenticated with check (public.is_reader());
create policy client_errors_select on public.client_errors for select to authenticated using (public.is_member());
create policy client_errors_delete on public.client_errors for delete to authenticated using (public.is_member());

-- 90일이 지난 오류는 매주 일요일 4시(한국 시간, 토요일 UTC 19시)에 지웁니다.
select cron.schedule(
  'ngmg-client-errors-cleanup',
  '0 19 * * 6',
  $$delete from public.client_errors where created_at < now() - interval '90 days'$$
);
