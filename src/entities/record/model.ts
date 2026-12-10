import { ANGLERS, type PlaceKind } from '@/shared/api';

export { ANGLERS };

/** record 도메인 타입 */

export type RecordPhoto = { id: string; storage_path: string; position: number; url: string };

/** 낚시 기록에 딸린 잡은 물고기 한 마리. 조사는 '김 조사', '류 조사' 둘 중 하나입니다. */
export type FishCatch = {
  id: string;
  angler: string;
  species: string;
  length_cm: number;
  photo_path: string | null;
  position: number;
  photo_url?: string;
  /** 작게 보이는 곳에 쓰는 썸네일 주소. 썸네일이 없는 예전 사진은 원본 주소입니다. */
  photo_thumb_url?: string;
  /** 대표 사진 다음의 사진들(최대 4장, 대표까지 5장) */
  extra_photo_paths?: string[];
  /** 대표 사진 다음 사진들의 원본·썸네일 주소 */
  extra_photos?: { path: string; url?: string; thumb?: string }[];
};

/** 조사별 평점 (0.5점 단위, 0.5~5점). 준 사람만 들어 있습니다. */
export type AnglerRatings = Partial<Record<string, number>>;

/** 맛집 기록의 메뉴 한 개 */
export type MenuItem = {
  id: string;
  name: string;
  price: number | null;
  /** 두 조사가 모두 준 평점의 평균. 한 사람만 주면 비어 있습니다. (예전 기록은 하나만 준 평점) */
  rating: number | null;
  angler_ratings: AnglerRatings;
  photo_path: string | null;
  position: number;
  photo_url?: string;
  /** 작게 보이는 곳에 쓰는 썸네일 주소. 썸네일이 없는 예전 사진은 원본 주소입니다. */
  photo_thumb_url?: string;
  /** 대표 사진 다음의 사진들(최대 4장, 대표까지 5장) */
  extra_photo_paths?: string[];
  /** 대표 사진 다음 사진들의 원본·썸네일 주소 */
  extra_photos?: { path: string; url?: string; thumb?: string }[];
};

/** 기록에 남긴 장비 세트. 그때의 장비 이름을 그대로 담아 장비를 고치거나 지워도 기록은 그대로입니다. */
export type RecordGearSet = {
  angler: string;
  name: string;
  items: { gear_id: string | null; category: string; subcategory: string; label: string }[];
};

/** 기록의 자세한 항목. 낚시는 인원부터 수온까지, 맛집은 메뉴와 가격을 씁니다. */
export type RecordDetails = {
  people: number | null;
  companions: string;
  gear: string;
  rig: string;
  bait: string;
  weather: string;
  tide: string;
  wind: string;
  water_temp: string;
  menu: string;
  price: number | null;
};

export type PlaceRecord = RecordDetails & {
  id: string;
  /** 그날 안의 순서(작을수록 먼저). 같으면 만든 순서 */
  day_order?: number;
  place_id: string;
  visited_on: string;
  /** 연박이면 마지막 날, 당일이면 visited_on과 같습니다. */
  end_date: string;
  catches: string;
  memo: string;
  rating: number | null;
  event_id: string | null;
  place: { id: string; name: string; kind: PlaceKind };
  photos: RecordPhoto[];
  fish: FishCatch[];
  menu_items: MenuItem[];
  gear_sets: RecordGearSet[];
  angler_ratings: AnglerRatings;
  /** 혼자 다녀왔으면 그 조사. 그 사람의 평점이 곧 평점입니다. 비어 있으면 두 사람이 함께 다녀온 기록입니다. */
  solo_angler?: string | null;
  /** 마지막으로 고친 시각. 두 사람이 동시에 고쳤는지 확인하는 데 씁니다. */
  updated_at?: string;
};

/** 물고기 한 마리를 '감성돔 38.5cm'처럼 읽습니다. */
export const fishLabel = (fish: Pick<FishCatch, 'species' | 'length_cm'>) => `${fish.species || '물고기'} ${Number(fish.length_cm)}cm`;

/** 검색어의 특수 문자는 PostgREST 조건을 깨뜨릴 수 있어 빈칸으로 바꿉니다. */
export const cleanKeyword = (keyword: string) => keyword.replace(/[\\"%_]/g, ' ').trim();

/** 기록 검색 조건. fishRecordIds는 어종이 맞는 물고기가 있는 기록, placeIds는 이름이 맞는 장소입니다. */
export const recordSearchFilter = (text: string, fishRecordIds: string[] = [], placeIds: string[] = []) =>
  [
    ...['catches', 'memo', 'menu', 'companions'].map((column) => `${column}.ilike."%${text}%"`),
    ...(fishRecordIds.length ? [`id.in.(${fishRecordIds.join(',')})`] : []),
    ...(placeIds.length ? [`place_id.in.(${placeIds.join(',')})`] : []),
  ].join(',');

export const summarizeRecords = (records: Pick<PlaceRecord, 'visited_on' | 'rating'>[]) => {
  const ratings = records.flatMap((record) => record.rating ?? []);
  return {
    count: records.length,
    averageRating: ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null,
    lastVisited: records.reduce<string | null>((last, record) => (!last || record.visited_on > last ? record.visited_on : last), null),
  };
};

type TextField = Exclude<keyof RecordDetails, 'people' | 'price'>;

/** 기록 폼의 날씨 상태 */
export const WEATHER_STATES = ['맑음', '구름', '흐림', '비', '폭우', '눈', '안개'];

/** 기록 폼에서 입력받는 항목 */
export const RECORD_FIELDS: Record<PlaceKind, { name: TextField; label: string; placeholder?: string }[]> = {
  fishing: [], // 장비·채비·미끼는 사용자 요청으로 받지 않습니다(예전 값은 저장해 둔 채 둡니다).
  restaurant: [], // 메뉴는 MenuFieldset에서 줄마다 받습니다.
  lodging: [],
  outbound: [],
  etc: [],
};

/** 기록 카드에 보여 주는 항목. 물때·바람·수온처럼 지금은 입력받지 않아도 예전에 남긴 값은 보여 줍니다. 인원과 동행은 저장만 되어 있고, 날씨는 날짜 옆에 보여 줍니다. */
export const RECORD_LABELS: { name: TextField; label: string }[] = [
  { name: 'tide', label: '물때' },
  { name: 'wind', label: '바람' },
  { name: 'water_temp', label: '수온' },
  { name: 'menu', label: '음식' },
];


type MenuDraft = { name: string; price: string };

/** 메뉴 칸에 남길 글. 검색과 내보내기에 씁니다. */
export const formatMenu = (items: MenuDraft[]) =>
  items
    .map(({ name, price }) => ({ name: name.trim(), price }))
    .filter(({ name }) => name)
    .map(({ name, price }) => (price ? `${name} ${Number(price)}원` : name))
    .join(' / ');

/** 평점을 주는 사람. 혼자 다녀온 기록은 그 사람만, 함께 다녀온 기록은 두 조사 모두입니다. */
export const ratersOf = (soloAngler?: string | null): readonly string[] => (soloAngler ? [soloAngler] : ANGLERS);

const given = (ratings: AnglerRatings = {}, raters: readonly string[] = ANGLERS) => raters.filter((angler) => typeof ratings[angler] === 'number');

/** 평점들의 평균(소수 첫째 자리까지 반올림). 평점이 없으면 undefined입니다. */
export const averageRating = (values: number[]) => (values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : undefined);

/** 평점을 '4.5점'처럼 씁니다. */
export const formatRating = (rating: number) => `${rating.toFixed(1)}점`;

/** 평점을 주는 사람(raters)이 모두 준 평점의 평균(소수 첫째 자리). 혼자 다녀온 기록은 그 사람의 평점입니다. 아직 다 주지 않았으면 null입니다. */
export const combinedRating = (ratings: AnglerRatings = {}, raters: readonly string[] = ANGLERS) => {
  const values = given(ratings, raters).map((angler) => ratings[angler]!);
  return values.length > 0 && values.length === raters.length ? averageRating(values)! : null;
};

/** 일부만 평점을 줘 나머지 사람을 기다리는지. 혼자 다녀온 기록(평점을 주는 사람이 한 명)은 기다리지 않습니다. */
export const isPartialRating = (ratings: AnglerRatings = {}, raters: readonly string[] = ANGLERS) => {
  const count = given(ratings, raters).length;
  return count > 0 && count < raters.length;
};

/** 아직 평점을 주지 않은 조사 */
export const missingRaters = (ratings: AnglerRatings = {}, raters: readonly string[] = ANGLERS) => raters.filter((angler) => typeof ratings[angler] !== 'number');

/** '김 조사 4점 / 류 조사 5점' */
export const ratingDetail = (ratings: AnglerRatings = {}) => given(ratings).map((angler) => `${angler} ${ratings[angler]}점`).join(' / ');

/** 한 사람만 준 평점의 안내: '김 조사 평점을 기다리는 중 (류 조사 3.5점)' */
export const pendingRatingText = (ratings: AnglerRatings = {}) => `${missingRaters(ratings).join(', ')} 평점을 기다리는 중 (${ratingDetail(ratings)})`;

/** 기록이나 메뉴 가운데 한 사람만 평점을 준 것이 있으면 평점을 기다리는 기록입니다. 혼자 다녀온 기록은 기다리지 않습니다(DB의 pending_ratings와 같음). */
export const pendingRating = (record: { solo_angler?: string | null; angler_ratings?: AnglerRatings; menu_items?: { angler_ratings?: AnglerRatings }[] }) => {
  const raters = ratersOf(record.solo_angler);
  return isPartialRating(record.angler_ratings, raters) || (record.menu_items ?? []).some((item) => isPartialRating(item.angler_ratings, raters));
};
