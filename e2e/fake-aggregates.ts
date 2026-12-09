// E2E 가짜 서버의 집계 함수(supabase/migrations/20261128000000_aggregates.sql). 같은 규칙을 JS로 따라 합니다.
import type { Row, Seed } from './fake-server.ts';

type Db = Seed;
type Joined = Row & { place: Row };
type Item = Row & { name: string; record: Joined };
const ko = (a: string, b: string) => a.localeCompare(b, 'ko');
const byId = (a: Row, b: Row) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const tidy = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ');
const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

const joined = (db: Db) => {
  const places = new Map((db.places ?? []).map((place) => [place.id, place]));
  const records = new Map((db.records ?? []).map((record) => [record.id, { ...record, place: places.get(record.place_id as string)! } as Joined]));
  // 기록을 지워도 가짜 서버는 물고기·메뉴를 남기므로, 기록이 있는 행만 씁니다(실제 SQL의 inner join과 같음).
  const linked = (rows: Row[] = []) => rows.filter((row) => records.has(row.record_id as string));
  return { records, linked, recordOf: (row: Row) => records.get(row.record_id as string)! };
};

const placeRatings = (db: Db) => {
  const grouped = new Map<string, number[]>();
  (db.records ?? []).filter((record) => record.rating != null).forEach((record) => grouped.set(record.place_id as string, [...(grouped.get(record.place_id as string) ?? []), Number(record.rating)]));
  return [...grouped].map(([place_id, values]) => ({ place_id, rating: average(values) }));
};

const speciesOptions = (db: Db) => {
  const counts = new Map<string, number>();
  (db.fish_catches ?? []).forEach((fish) => {
    const name = String(fish.species ?? '').trim();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  });
  return [...counts].sort((a, b) => b[1] - a[1] || ko(a[0], b[0])).map(([name]) => name);
};

const statYears = (db: Db) => [...new Set((db.records ?? []).map((record) => Number(String(record.visited_on).slice(0, 4))))].sort((a, b) => b - a);

// angler_trips: 조사마다 낚시 기록의 날짜 수. 함께 다녀온 기록은 두 사람 모두, 혼자 다녀온 기록은 그 사람만 셉니다.
// angler_fish: 그 낚시 기록들에서 조사마다 잡은 물고기 수(20261202000000_angler_stats.sql).
// angler_catch_days: 조사마다 다녀온 기록에서 자기 물고기가 있는 날 수(20261203000000_stats_by_angler.sql).
// year가 null이면 모든 해를 합친 전체 통계, angler_max_fish는 조사마다 가장 큰 물고기입니다(20261204000000_stats_all_years.sql).
const yearStats = (db: Db, year: number | null, anglers: string[]) => {
  const { records } = joined(db);
  const inYear = [...records.values()].filter((record) => String(record.visited_on).startsWith(String(year)) || year === null);
  const fishing = inYear.filter((record) => record.place.kind === 'fishing');
  const days = (list: typeof fishing) => new Set(list.map((record) => record.visited_on)).size;
  const rank = (list: typeof inYear) => {
    const byPlace = new Map<string, { id: string; name: string; count: number; ratings: number[] }>();
    list.forEach((record) => {
      const row = byPlace.get(record.place.id) ?? { id: record.place.id, name: record.place.name as string, count: 0, ratings: [] };
      row.count += 1;
      if (record.rating != null) row.ratings.push(Number(record.rating));
      byPlace.set(record.place.id, row);
    });
    const rows = [...byPlace.values()].sort((a, b) => b.count - a.count || ko(a.name, b.name));
    return rows.slice(0, 5).map(({ ratings, ...row }) => ({ ...row, rating: average(ratings), rank: rows.findIndex((other) => other.count === row.count) + 1 }));
  };
  const fishingIds = new Set(fishing.map((record) => record.id));
  const caught = (db.fish_catches ?? []).filter((fish) => fishingIds.has(fish.record_id as string));
  const went = (angler: string) => fishing.filter((record) => !record.solo_angler || record.solo_angler === angler);
  const perAngler = <T,>(value: (angler: string) => T) => Object.fromEntries(anglers.map((angler) => [angler, value(angler)]));
  return {
    trips: days(fishing),
    angler_trips: perAngler((angler) => days(went(angler))),
    angler_catch_days: perAngler((angler) => days(went(angler).filter((record) => caught.some((fish) => fish.record_id === record.id && fish.angler === angler)))),
    angler_max_fish: Object.fromEntries(anglers.flatMap((angler) => {
      // 길이가 같으면 더 최근에 잡은 것(방문일이 늦은 것)입니다.
      const date = (fish: Row) => String(joined(db).recordOf(fish).visited_on);
      const best = caught.filter((fish) => fish.angler === angler && fish.length_cm != null).sort((a, b) => Number(b.length_cm) - Number(a.length_cm) || date(b).localeCompare(date(a)) || byId(a, b))[0];
      return best ? [[angler, { species: best.species, length_cm: Number(best.length_cm) }]] : [];
    })),
    fish: caught.length,
    angler_fish: perAngler((angler) => caught.filter((fish) => fish.angler === angler).length),
    spots: rank(fishing),
    restaurants: rank(inYear.filter((record) => record.place.kind === 'restaurant')),
  };
};

const fishDex = (db: Db) => {
  const { recordOf, linked } = joined(db);
  const fish = [...linked(db.fish_catches)].sort(byId).map((row) => ({ ...row, name: tidy(row.species), record: recordOf(row) }) as Item).filter((row) => row.name);
  const order = (a: (typeof fish)[number], b: (typeof fish)[number]) => String(a.record.visited_on).localeCompare(String(b.record.visited_on)) || byId(a, b);
  const groups = new Map<string, typeof fish>();
  [...fish].sort(order).forEach((row) => groups.set(row.name, [...(groups.get(row.name) ?? []), row]));
  return [...groups].map(([species, items], index) => {
    const big = items.reduce((best, item) => (Number(item.length_cm) > Number(best.length_cm) ? item : best));
    return { number: index + 1, species, count: items.length, id: big.id, angler: big.angler, length_cm: big.length_cm, photo_path: big.photo_path ?? null, position: big.position, visited_on: big.record.visited_on, place_name: big.record.place.name };
  });
};

const menuDex = (db: Db) => {
  const { recordOf, linked } = joined(db);
  const items = [...linked(db.menu_items)].map((row) => ({ ...row, name: tidy(row.name), record: recordOf(row) }) as Item).filter((row) => row.name);
  // 최근 순: 방문일, 기록을 남긴 때, 줄 순서, id
  items.sort(
    (a, b) =>
      String(b.record.visited_on).localeCompare(String(a.record.visited_on)) ||
      String(b.record.created_at ?? '').localeCompare(String(a.record.created_at ?? '')) ||
      Number(b.position) - Number(a.position) ||
      byId(b, a),
  );
  const groups = new Map<string, typeof items>();
  items.forEach((row) => groups.set(row.name, [...(groups.get(row.name) ?? []), row]));
  return [...groups]
    .map(([name, newest]) => {
      const prices = newest.flatMap((item) => (item.price == null ? [] : [Number(item.price)]));
      const latest = newest[0]!;
      return {
        name,
        count: newest.length,
        price: prices[0] ?? null,
        price_change: prices.length >= 2 ? prices[0]! - prices[1]! : null,
        rating: average(newest.flatMap((item) => (item.rating == null ? [] : [Number(item.rating)]))),
        photo_path: newest.find((item) => item.photo_path)?.photo_path ?? null,
        angler_ratings_newest: newest.map((item) => item.angler_ratings).filter((ratings) => ratings && Object.keys(ratings).length),
        latest_id: latest.id,
        latest_price: num(latest.price),
        latest_rating: num(latest.rating),
        latest_visited_on: latest.record.visited_on,
        place_name: latest.record.place.name,
      };
    })
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || ko(a.name, b.name));
};

const partialRating = (ratings: unknown, anglers: string[]) => {
  const given = anglers.filter((angler) => typeof (ratings as Record<string, unknown> | null)?.[angler] === 'number').length;
  return given > 0 && given < anglers.length;
};

// 혼자 다녀온 기록(solo_angler)은 기다리지 않습니다(20261201000000_solo_rating.sql).
const pendingRatings = (db: Db, anglers: string[]) => {
  const { records, linked } = joined(db);
  const menu = linked(db.menu_items);
  return [...records.values()]
    .map((record) => ({ record, menu: menu.filter((item) => item.record_id === record.id) }))
    .filter(({ record }) => !record.solo_angler)
    .filter(({ record, menu }) => partialRating(record.angler_ratings, anglers) || menu.some((item) => partialRating(item.angler_ratings, anglers)))
    .sort((a, b) => String(b.record.visited_on).localeCompare(String(a.record.visited_on)))
    .map(({ record, menu }) => ({ id: record.id, visited_on: record.visited_on, place_name: record.place.name, angler_ratings: record.angler_ratings ?? null, menu_ratings: menu.map((item) => item.angler_ratings ?? null) }));
};

/** GET으로 받은 배열 인자('{김 조사,류 조사}')를 목록으로 바꿉니다. */
const list = (value: unknown): string[] => {
  if (Array.isArray(value)) return value as string[];
  return String(value ?? '').replace(/^\{|\}$/g, '').split(',').filter(Boolean);
};

/** 집계 함수 이름이면 결과를, 아니면 undefined를 돌려줍니다. */
export const aggregate = (db: Db, name: string, body: { target_year?: number | null; anglers?: unknown }) => {
  if (name === 'pending_ratings') return pendingRatings(db, list(body.anglers));
  if (name === 'place_ratings') return placeRatings(db);
  if (name === 'species_options') return speciesOptions(db);
  if (name === 'stat_years') return statYears(db);
  if (name === 'year_stats') return yearStats(db, body.target_year == null ? null : Number(body.target_year), list(body.anglers));
  if (name === 'fish_dex') return fishDex(db);
  if (name === 'menu_dex') return menuDex(db);
  return undefined;
};
