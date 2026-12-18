import type { Place } from '@/shared/api';
import { isClosedToday } from '../model/hours';

/** 폐점한 장소면 '폐점', 오늘이 휴무 요일이면 '오늘 휴무' 배지를 띄웁니다. 색만이 아니라 글자로 알립니다. */
export const ClosedToday = ({ place }: { place: Pick<Place, 'closed_days' | 'closed'> }) =>
  // 폐점이 휴무보다 앞섭니다. 폐점한 가게에 '오늘 휴무'를 함께 띄우지 않습니다.
  place.closed ? <span className="badge badge-closed">폐점</span> : isClosedToday(place) ? <span className="badge badge-closed">오늘 휴무</span> : null;
