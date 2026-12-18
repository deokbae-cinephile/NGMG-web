export type PlaceKind = 'fishing' | 'restaurant' | 'lodging' | 'etc';

export type Place = {
  id: string;
  name: string;
  kind: PlaceKind;
  address: string;
  latitude: number;
  longitude: number;
  memo: string;
  photo_path: string | null;
  /** 맛집 영업시간('11:00:00')과 휴무 요일(0=일 … 6=토). 다른 분류는 비워 둡니다. */
  open_time?: string | null;
  close_time?: string | null;
  closed_days?: number[];
  /** 폐점한 장소인지. 모든 분류에 쓰며, 켜져 있으면 새 일정·새 기록에 고를 수 없습니다. */
  closed?: boolean;
  created_at?: string;
  /** 화면에 보여 줄 서명된 사진 주소 (저장하지 않습니다) */
  photo_url?: string;
  /** 작게 보이는 곳에 쓰는 썸네일 주소. 썸네일이 없는 예전 사진은 원본 주소입니다. */
  photo_thumb_url?: string;
};

/** 아직 저장하지 않았을 수 있는 장소. id가 있으면 저장된 장소입니다. */
export type PlaceDraft = Omit<Place, 'id' | 'memo' | 'photo_path' | 'photo_url' | 'photo_thumb_url' | 'created_at'> & { id?: string; memo?: string; photo_path?: string | null };

export type CalendarEvent = {
  id: string;
  /** 그날 안의 순서(작을수록 먼저). 같으면 시작 시간 순서 */
  day_order?: number;
  date: string;
  /** 연박이면 마지막 날, 당일이면 date와 같습니다. */
  end_date: string;
  start_time: string;
  end_time: string | null;
  title: string;
  place_id: string | null;
  memo: string;
  /** 조사마다 고른 장비 세트(예전 기능, 화면에서는 쓰지 않음) */
  gear_set_ids: string[];
  /** 챙길 장비(angler_gear id)와 그중 챙긴 것 */
  gear_ids: string[];
  packed_gear_ids: string[];
  place: Place | null;
};