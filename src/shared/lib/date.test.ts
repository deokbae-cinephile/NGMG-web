import { describe, it, expect } from 'vitest';
import {
  parseDateKey,
  toDateKey,
  addDays,
  startOfMonth,
  endOfMonth,
  normalizeDateKey,
  formatDday,
  formatDate,
  formatDayLabel,
  eachDay,
  formatStay,
  formatDateRange,
} from '@/shared/lib/date';

describe('parseDateKey', () => {
  it('올바른 날짜 키를 Date로 파싱한다', () => {
    const result = parseDateKey('2026-11-27');
    expect(result.getTime()).toBe(new Date(2026, 10, 27).getTime());
  });

  it('잘못된 형식은 Invalid Date를 반환한다', () => {
    expect(Number.isNaN(parseDateKey('2026/11/27').getTime())).toBe(true);
    expect(Number.isNaN(parseDateKey('invalid').getTime())).toBe(true);
  });

  it('없는 날짜는 Invalid Date를 반환한다', () => {
    expect(Number.isNaN(parseDateKey('2026-02-31').getTime())).toBe(true);
  });
});

describe('toDateKey', () => {
  it('Date를 yyyy-MM-dd 형식으로 변환한다', () => {
    expect(toDateKey(new Date(2026, 10, 27))).toBe('2026-11-27');
  });
});

describe('addDays', () => {
  it('날짜에 일수를 더한다', () => {
    const base = new Date(2026, 10, 27);
    const result = addDays(base, 5);
    expect(toDateKey(result)).toBe('2026-12-02');
  });

  it('마이너스 일수도 처리한다', () => {
    const base = new Date(2026, 11, 2);
    const result = addDays(base, -5);
    expect(toDateKey(result)).toBe('2026-11-27');
  });
});

describe('startOfMonth', () => {
  it('월의 첫 날을 반환한다', () => {
    expect(toDateKey(startOfMonth(new Date(2026, 10, 27)))).toBe('2026-11-01');
  });
});

describe('endOfMonth', () => {
  it('월의 마지막 날을 반환한다', () => {
    expect(toDateKey(endOfMonth(new Date(2026, 10, 27)))).toBe('2026-11-30');
    expect(toDateKey(endOfMonth(new Date(2026, 1, 15)))).toBe('2026-02-28');
  });
});

describe('normalizeDateKey', () => {
  it('올바른 키는 그대로 반환한다', () => {
    expect(normalizeDateKey('2026-11-27')).toBe('2026-11-27');
  });

  it('null은 오늘 날짜를 반환한다', () => {
    const result = normalizeDateKey(null);
    const today = toDateKey(new Date());
    expect(result).toBe(today);
  });

  it('잘못된 키는 오늘 날짜를 반환한다', () => {
    const result = normalizeDateKey('invalid');
    const today = toDateKey(new Date());
    expect(result).toBe(today);
  });

  it('빈 문자열은 오늘 날짜를 반환한다', () => {
    const result = normalizeDateKey('');
    const today = toDateKey(new Date());
    expect(result).toBe(today);
  });
});

describe('formatDday', () => {
  it('오늘은 "오늘"을 반환한다', () => {
    const today = toDateKey(new Date());
    expect(formatDday(today)).toBe('오늘');
  });

  it('과거는 D+를 반환한다', () => {
    expect(formatDday('2026-11-25')).toContain('D+');
  });

  it('미래는 D-를 반환한다', () => {
    const future = new Date();
    future.setDate(future.getDate() + 5);
    const futureKey = toDateKey(future);
    expect(formatDday(futureKey)).toContain('D-');
  });
});

describe('formatDate', () => {
  it('날짜를 한국어 형식으로 변환한다', () => {
    expect(formatDate('2026-11-27')).toBe('2026년 11월 27일 (금)');
  });
});

describe('formatDayLabel', () => {
  it('일련번호와 요일을 포함한다', () => {
    const date = new Date(2026, 10, 27);
    expect(formatDayLabel(date)).toBe('27 일 (금), 2026년 11월');
  });
});

describe('eachDay', () => {
  it('시작일부터 끝날까지 모든 날짜 키를 반환한다', () => {
    const result = eachDay('2026-11-27', '2026-11-30');
    expect(result).toEqual(['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']);
  });

  it('같은 날짜는 하루만 반환한다', () => {
    const result = eachDay('2026-11-27', '2026-11-27');
    expect(result).toEqual(['2026-11-27']);
  });

  it('시작일이 끝일보다 늦으면 빈 배열을 반환한다', () => {
    const result = eachDay('2026-11-30', '2026-11-27');
    expect(result).toEqual([]);
  });
});

describe('formatStay', () => {
  it('연박이면 "N박 N+1일" 형식으로 반환한다', () => {
    expect(formatStay('2026-11-27', '2026-11-29')).toBe('2박 3일');
  });

  it('당일이면 빈 문자열을 반환한다', () => {
    expect(formatStay('2026-11-27', '2026-11-27')).toBe('');
  });
});

describe('formatDateRange', () => {
  it('시작일과 끝일을 모두 표시한다', () => {
    expect(formatDateRange('2026-11-27', '2026-11-28')).toBe('2026년 11월 27일 (금) – 11월 28일 (토)');
  });

  it('같은 달이면 월만 반복하지 않는다', () => {
    expect(formatDateRange('2026-11-27', '2026-11-28')).toContain('11월 28일 (토)');
  });

  it('시작일과 끝일이 같으면 하루만 표시한다', () => {
    expect(formatDateRange('2026-11-27', '2026-11-27')).toBe('2026년 11월 27일 (금)');
  });

  it('연도가 다르면 끝 일에 연도를 표시한다', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('2026년 12월 30일 (수) – 2027년 1월 2일 (토)');
  });
});