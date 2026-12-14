-- 기록 검색을 DB에서 합니다. 예전에는 어종이 맞는 기록 id(500개까지)와 이름이 맞는 장소 id(200개까지)를 먼저 받아
-- 조회 주소의 조건에 모두 넣었습니다. 기록이 늘면 주소가 너무 길어져 요청이 실패하거나, 한도를 넘는 결과가 빠질 수 있었습니다.
-- records 표의 행을 그대로 돌려주므로 앱은 표를 읽을 때처럼 연결 표(장소·사진·물고기·음식), 분류 조건, 정렬, 페이지를 그대로 붙입니다.
-- security invoker라 읽기 RLS(is_reader)가 그대로 적용됩니다.
-- 찾는 곳: 기록의 조과·메모·음식·동행 글, 잡은 물고기의 어종, 장소 이름. 찾는 말의 %, _, \는 글자 그대로 찾습니다.
create or replace function public.search_records(keyword text)
returns setof public.records
language sql
stable
security invoker
set search_path = public
as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(keyword, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select r.*
  from public.records r, q
  where r.catches ilike q.pattern
    or r.memo ilike q.pattern
    or r.menu ilike q.pattern
    or r.companions ilike q.pattern
    or exists (select 1 from public.fish_catches f where f.record_id = r.id and f.species ilike q.pattern)
    or exists (select 1 from public.places p where p.id = r.place_id and p.name ilike q.pattern);
$$;

revoke execute on function public.search_records(text) from public, anon;
grant execute on function public.search_records(text) to authenticated;
