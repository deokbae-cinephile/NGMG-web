-- 출조 장소 분류 추가: places.kind에 'outbound'를 허용합니다.
alter table public.places drop constraint places_kind_check;
alter table public.places add constraint places_kind_check check (kind in ('fishing', 'restaurant', 'lodging', 'etc', 'outbound'));