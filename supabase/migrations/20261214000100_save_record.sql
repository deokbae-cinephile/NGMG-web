-- 기록 저장을 한 번의 호출(한 트랜잭션)로 합니다. 예전에는 앱이 기록 → 사진 줄 → 물고기 → 음식을 따로 요청해,
-- 중간에 실패하면 일부만 저장됐고, '다른 사람이 먼저 고쳤는지' 확인과 저장 사이에 틈이 있었습니다.
-- 이제 앱은 새 사진 파일을 먼저 올린 뒤 이 함수를 한 번 부르고, 성공한 다음에 빠진 사진 파일을 지웁니다.
-- security invoker라 RLS(쓰기는 is_member)가 그대로 적용됩니다. 실패하면 하나도 바뀌지 않습니다.
--
-- payload: records의 칸(id 필수). 보낸 칸만 고칩니다(예전 대기열 항목처럼 칸이 빠진 내용은 DB의 값을 그대로 둠).
-- base_updated_at: 폼을 열 때의 수정 시각. 그 뒤 바뀌었고 force가 아니면 'record_conflict' 오류(자세한 내용에 지금 수정 시각)를 냅니다.
-- photos: 새로 올린 기록 사진 [{storage_path, position}], fish·menu: 저장할 물고기·음식 줄, removed_*: 지울 줄의 id.
-- 돌려주는 값: 저장한 뒤의 수정 시각.
create or replace function public.save_record(
  payload jsonb,
  base_updated_at timestamptz default null,
  force boolean default false,
  removed_photo_ids uuid[] default '{}',
  photos jsonb default '[]',
  fish jsonb default '[]',
  removed_fish_ids uuid[] default '{}',
  menu jsonb default '[]',
  removed_menu_ids uuid[] default '{}'
)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  rid uuid := (payload ->> 'id')::uuid;
  current_updated timestamptz;
  saved timestamptz;
begin
  if rid is null then
    raise exception 'record id is required';
  end if;

  -- 같은 기록을 동시에 저장하면 한쪽이 기다렸다가 아래 비교에 걸립니다.
  select r.updated_at into current_updated from public.records r where r.id = rid for update;
  if found and base_updated_at is not null and not force and current_updated is distinct from base_updated_at then
    raise exception 'record_conflict' using detail = to_char(current_updated at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  end if;

  insert into public.records as r (id, place_id, event_id, visited_on, end_date, catches, memo, companions, gear, rig, bait, weather, tide, wind, water_temp, menu, rating, angler_ratings, solo_angler, gear_sets, people, price)
  select x.id, x.place_id, x.event_id, x.visited_on, coalesce(x.end_date, x.visited_on), coalesce(x.catches, ''), coalesce(x.memo, ''), coalesce(x.companions, ''), coalesce(x.gear, ''), coalesce(x.rig, ''), coalesce(x.bait, ''), coalesce(x.weather, ''), coalesce(x.tide, ''), coalesce(x.wind, ''), coalesce(x.water_temp, ''), coalesce(x.menu, ''), x.rating, coalesce(x.angler_ratings, '{}'::jsonb), x.solo_angler, coalesce(x.gear_sets, '[]'::jsonb), x.people, x.price
  from jsonb_populate_record(null::public.records, payload) as x
  on conflict (id) do update set
    place_id = case when payload ? 'place_id' then excluded.place_id else r.place_id end,
    event_id = case when payload ? 'event_id' then excluded.event_id else r.event_id end,
    visited_on = case when payload ? 'visited_on' then excluded.visited_on else r.visited_on end,
    end_date = case when payload ? 'end_date' then excluded.end_date else r.end_date end,
    catches = case when payload ? 'catches' then excluded.catches else r.catches end,
    memo = case when payload ? 'memo' then excluded.memo else r.memo end,
    companions = case when payload ? 'companions' then excluded.companions else r.companions end,
    gear = case when payload ? 'gear' then excluded.gear else r.gear end,
    rig = case when payload ? 'rig' then excluded.rig else r.rig end,
    bait = case when payload ? 'bait' then excluded.bait else r.bait end,
    weather = case when payload ? 'weather' then excluded.weather else r.weather end,
    tide = case when payload ? 'tide' then excluded.tide else r.tide end,
    wind = case when payload ? 'wind' then excluded.wind else r.wind end,
    water_temp = case when payload ? 'water_temp' then excluded.water_temp else r.water_temp end,
    menu = case when payload ? 'menu' then excluded.menu else r.menu end,
    rating = case when payload ? 'rating' then excluded.rating else r.rating end,
    angler_ratings = case when payload ? 'angler_ratings' then excluded.angler_ratings else r.angler_ratings end,
    solo_angler = case when payload ? 'solo_angler' then excluded.solo_angler else r.solo_angler end,
    gear_sets = case when payload ? 'gear_sets' then excluded.gear_sets else r.gear_sets end,
    people = case when payload ? 'people' then excluded.people else r.people end,
    price = case when payload ? 'price' then excluded.price else r.price end
  returning r.updated_at into saved;

  delete from public.record_photos p where p.record_id = rid and p.id = any(removed_photo_ids);
  insert into public.record_photos as p (record_id, storage_path, position)
  select rid, x.storage_path, coalesce(x.position, 0)
  from jsonb_to_recordset(photos) as x(storage_path text, position integer)
  on conflict (storage_path) do update set record_id = excluded.record_id, position = excluded.position;

  delete from public.fish_catches f where f.record_id = rid and f.id = any(removed_fish_ids);
  insert into public.fish_catches as f (id, record_id, angler, species, length_cm, photo_path, extra_photo_paths, position)
  select coalesce(x.id, gen_random_uuid()), rid, x.angler, coalesce(x.species, ''), x.length_cm, x.photo_path, coalesce(x.extra_photo_paths, '{}'), coalesce(x.position, 0)
  from jsonb_to_recordset(fish) as x(id uuid, angler text, species text, length_cm numeric, photo_path text, extra_photo_paths text[], position integer)
  on conflict (id) do update set
    record_id = excluded.record_id, angler = excluded.angler, species = excluded.species, length_cm = excluded.length_cm,
    photo_path = excluded.photo_path, extra_photo_paths = excluded.extra_photo_paths, position = excluded.position;

  delete from public.menu_items m where m.record_id = rid and m.id = any(removed_menu_ids);
  insert into public.menu_items as m (id, record_id, name, price, rating, angler_ratings, photo_path, extra_photo_paths, position)
  select coalesce(x.id, gen_random_uuid()), rid, x.name, x.price, x.rating, coalesce(x.angler_ratings, '{}'::jsonb), x.photo_path, coalesce(x.extra_photo_paths, '{}'), coalesce(x.position, 0)
  from jsonb_to_recordset(menu) as x(id uuid, name text, price integer, rating numeric, angler_ratings jsonb, photo_path text, extra_photo_paths text[], position integer)
  on conflict (id) do update set
    record_id = excluded.record_id, name = excluded.name, price = excluded.price, rating = excluded.rating, angler_ratings = excluded.angler_ratings,
    photo_path = excluded.photo_path, extra_photo_paths = excluded.extra_photo_paths, position = excluded.position;

  return saved;
end;
$$;

revoke execute on function public.save_record(jsonb, timestamptz, boolean, uuid[], jsonb, jsonb, uuid[], jsonb, uuid[]) from public, anon;
grant execute on function public.save_record(jsonb, timestamptz, boolean, uuid[], jsonb, jsonb, uuid[], jsonb, uuid[]) to authenticated;
