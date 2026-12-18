import { describe, expect, it } from 'vitest';
import { closedReason } from './hours';

describe('closedReason', () => {
  it('폐점한 장소는 휴무 요일이 없어도 어느 날짜든 고를 수 없다', () => {
    expect(closedReason({ closed: true, closed_days: [] }, '2026-11-12', '2026-11-12')).toBe('폐점한 장소');
    expect(closedReason({ closed: true }, '', '')).toBe('폐점한 장소');
  });

  it('폐점이 휴무 요일보다 앞선다', () => {
    expect(closedReason({ closed: true, closed_days: [3] }, '2026-11-11', '2026-11-11')).toBe('폐점한 장소');
  });

  it('폐점하지 않은 장소는 휴무 요일만 본다', () => {
    expect(closedReason({ closed: false, closed_days: [3] }, '2026-11-11', '2026-11-11')).toBe('11월 11일(수) 휴무');
    expect(closedReason({ closed: false, closed_days: [3] }, '2026-11-12', '2026-11-12')).toBeUndefined();
  });
});
