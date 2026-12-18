import type { Place } from '@/shared/api';
import { addDays, parseDateKey, toDateKey, WEEKDAYS } from '@/shared/lib';

/**
 * 맛집 영업 정보 한 줄: '11:00–21:00 · 월·화 휴무'. 적은 것만 씁니다(여는 시각만 있으면 '11:00부터').
 * 아무것도 없으면 빈 문자열입니다.
 */
/** 오늘이 휴무 요일인지(기기 시각 기준) */
export const isClosedToday = (place: Pick<Place, 'closed_days'>, now = new Date()) => (place.closed_days ?? []).includes(now.getDay());

export const formatHours = (place: Pick<Place, 'open_time' | 'close_time' | 'closed_days'>) => {
  const open = place.open_time?.slice(0, 5);
  const close = place.close_time?.slice(0, 5);
  const time = open && close ? `${open}–${close}` : open ? `${open}부터` : '';
  const days = [...(place.closed_days ?? [])].sort().map((day) => WEEKDAYS[day]).filter(Boolean);
  return [time, days.length ? `${days.join('·')} 휴무` : ''].filter(Boolean).join(' · ');
};

/**
 * 일정 날짜(시작~끝) 가운데 그 장소의 휴무 요일이 있으면 안내 글('11월 12일(수) 휴무')을, 없으면 undefined를 돌려줍니다.
 * 폐점한 장소는 날짜와 상관없이 '폐점한 장소'입니다.
 * 휴무 요일이 없는 장소(낚시 포인트 등)와 아직 저장하지 않은 장소는 늘 undefined입니다.
 */
export const closedReason = (place: Partial<Pick<Place, 'closed_days' | 'closed'>>, start: string, end: string) => {
  if (place.closed) return '폐점한 장소'; // 휴무 요일보다 먼저 봅니다. 어느 날짜로 바꿔도 고를 수 없습니다.
  const closed = place.closed_days ?? [];
  if (!closed.length || !start) return undefined;
  const last = end && end >= start ? end : start;
  // 7일이면 모든 요일을 지나므로 그 안에서 찾고, 찾는 즉시 멈춥니다(먼 종료 날짜를 넣어도 가볍게).
  let date = parseDateKey(start);
  if (Number.isNaN(date.getTime())) return undefined;
  for (let step = 0; step < 7 && toDateKey(date) <= last; step += 1, date = addDays(date, 1)) {
    if (closed.includes(date.getDay())) return `${date.getMonth() + 1}월 ${date.getDate()}일(${WEEKDAYS[date.getDay()]}) 휴무`;
  }
  return undefined;
};
