/** 기록 목록 조회: 전체 기록, 장소별, 날짜별, 장소 평점, 기록한 일정 */

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { supabase, type CalendarEvent, type PlaceKind } from '@/shared/api';
import type { PlaceRecord } from '../model';
import { PAGE_SIZE, SELECT, withPhotoUrls, type Row } from './shared';

/** 전체 기록 찾기 조건. 모두 함께 맞아야 합니다. */
type RecordFilters = { kind?: PlaceKind; keyword?: string };

const fetchPage = async (page: number, { kind, keyword = '' }: RecordFilters) => {
  const from = page * PAGE_SIZE;
  const text = keyword.trim();
  // 찾는 말이 있으면 DB 함수(search_records)가 조과·메모·음식·동행·어종·장소 이름에서 맞는 기록만 돌려줍니다. 조건·정렬·페이지는 표를 읽을 때와 같이 붙입니다.
  let query = text ? supabase.fromFunction('search_records', { keyword: text }).select(SELECT) : supabase.from('records').select(SELECT);
  if (kind) query = query.eq('place.kind', kind);
  // 표와 함수 두 조회의 결과 타입이 달라, 돌려받는 행의 모양을 여기서 한 번 정합니다.
  const { data, error } = (await query
    .order('visited_on', { ascending: false })
    .order('id')
    .range(from, from + PAGE_SIZE - 1)) as { data: Row[] | null; error: unknown };
  if (error || !data) throw new Error('기록을 불러오지 못했습니다.');
  return withPhotoUrls(data);
};

export const useRecordPages = (filters: RecordFilters) =>
  useInfiniteQuery({
    queryKey: ['records', 'all', filters],
    queryFn: ({ pageParam }) => fetchPage(pageParam, filters),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, lastParam) => (last.length === PAGE_SIZE ? lastParam + 1 : undefined),
  });

export const usePlaceRecords = (placeId: string) =>
  useQuery({
    queryKey: ['records', 'place', placeId],
    queryFn: async () => {
      const { data, error } = (await supabase
        .from('records')
        .select(SELECT)
        .eq('place_id', placeId)
        .order('visited_on', { ascending: false })) as { data: Row[] | null; error: unknown };
      if (error || !data) throw new Error('기록을 불러오지 못했습니다.');
      return withPhotoUrls(data);
    },
  });

export const useDayRecords = (date: string) =>
  useQuery({
    queryKey: ['records', 'day', date],
    queryFn: async () => {
      const { data, error } = (await supabase.from('records').select(SELECT).lte('visited_on', date).gte('end_date', date).order('day_order').order('created_at')) as {
        data: Row[] | null;
        error: unknown;
      };
      if (error || !data) throw new Error('기록을 불러오지 못했습니다.');
      return withPhotoUrls(data);
    },
  });

/** 장소별 평균 평점 (place_id → 1~5). 평점을 남긴 기록이 없는 장소는 없습니다. */
export const usePlaceRatings = () =>
  useQuery({
    queryKey: ['records', 'place-ratings'],
    queryFn: async () => {
      // 평균은 DB(place_ratings)가 냅니다.
      const rows = await supabase.read<{ place_id: string; rating: number }[]>('place_ratings', '평점을 불러오지 못했습니다.');
      return new Map(rows.map((row) => [row.place_id, Number(row.rating)]));
    },
  });

/** 이 일정들 중 이미 기록을 남긴 일정의 id. 일정에서 남긴 기록과, 같은 장소·같은 날짜에 따로 남긴 기록을 모두 봅니다. */
export const useRecordedEventIds = (events: Pick<CalendarEvent, 'id' | 'date' | 'end_date' | 'place_id'>[]) =>
  useQuery({
    queryKey: ['records', 'events', events.map((event) => `${event.id}:${event.date}:${event.end_date}:${event.place_id}`)],
    enabled: events.length > 0,
    queryFn: async () => {
      const columns = 'event_id, place_id, visited_on, end_date';
      const places = [...new Set(events.flatMap((event) => event.place_id ?? []))];
      // 장소로 찾을 때는 일정들이 걸친 기간과 겹치는 기록만 받습니다(자주 간 장소의 지난 기록을 모두 받지 않게).
      const first = events.reduce((min, event) => (event.date < min ? event.date : min), events[0]!.date);
      const last = events.reduce((max, event) => (event.end_date > max ? event.end_date : max), events[0]!.end_date);
      // 일정의 장소를 나중에 바꿔도 연결된 기록을 찾도록 일정 id로도 조회합니다.
      const [byPlace, byEvent] = await Promise.all([
        places.length ? supabase.from('records').select(columns).in('place_id', places).lte('visited_on', last).gte('end_date', first) : { data: [], error: null },
        supabase.from('records').select(columns).in('event_id', events.map((event) => event.id)),
      ]);
      if (byPlace.error || byEvent.error) throw new Error('기록을 불러오지 못했습니다.');
      const rows = [...byPlace.data, ...byEvent.data] as Pick<PlaceRecord, 'event_id' | 'place_id' | 'visited_on' | 'end_date'>[];
      return new Set(
        events
          .filter((event) => rows.some((row) => row.event_id === event.id || (row.place_id === event.place_id && row.visited_on <= event.end_date && row.end_date >= event.date)))
          .map((event) => event.id),
      );
    },
  });
