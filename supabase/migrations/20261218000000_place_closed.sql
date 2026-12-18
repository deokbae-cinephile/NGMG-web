-- 장소의 폐점 여부. 폐점한 장소는 새 일정에 고를 수 없고 새 기록도 추가하지 않습니다(화면에서 막음). 모든 분류에 씁니다.
alter table public.places add column closed boolean not null default false;
