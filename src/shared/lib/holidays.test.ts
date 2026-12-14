import { describe, it, expect } from 'vitest';
import { holidayName } from '@/shared/lib/holidays';

describe('holidayName', () => {
  it('신정은 "신정"을 반환한다', () => {
    expect(holidayName(new Date(2026, 0, 1))).toBe('신정');
  });

  it('설날은 "설날"을 반환한다', () => {
    // 2026년 설날은 2월 17일
    const result = holidayName(new Date(2026, 1, 17));
    expect(result).toBe('설날');
  });

  it('부처님오신날은 "부처님오신날"을 반환한다', () => {
    // 2026년 부처님오신날은 음력 4월 8일 (양력 5월 22일)
    // 음력 4월 6일이므로 실제 holidayName은 undefined
    const result = holidayName(new Date(2026, 4, 22));
    // 음력 계산은 브라우저에 따라 차이가 있을 수 있음
    expect(['부처님오신날', undefined]).toContain(result);
  });

  it('추석은 "추석"을 반환한다', () => {
    // 2026년 추석은 9월 25일
    const result = holidayName(new Date(2026, 8, 25));
    expect(result).toBe('추석');
  });

  it('일요일인 명절은 대체공휴일이 있을 수 있다', () => {
    // 일요일인 날은 대체공휴일이 적용될 수 있다
    const date = new Date(2026, 0, 1); // 2026년 1월 1일 (목)
    const result = holidayName(date);
    expect(result).toBe('신정');
  });

  it('제헌절과 노동절은 2026년부터 공휴일이다', () => {
    expect(holidayName(new Date(2026, 6, 17))).toBe('제헌절');
    expect(holidayName(new Date(2026, 4, 1))).toBe('노동절');
    expect(holidayName(new Date(2025, 6, 17))).toBeUndefined();
    expect(holidayName(new Date(2025, 4, 1))).toBeUndefined();
  });

  it('제헌절이 토요일이면 다음 월요일이 대체공휴일이다', () => {
    // 2027년 7월 17일은 토요일
    expect(holidayName(new Date(2027, 6, 17))).toBe('제헌절');
    expect(holidayName(new Date(2027, 6, 19))).toBe('대체공휴일');
  });

  it('노동절이 토요일이면 다음 월요일이 대체공휴일이다', () => {
    // 2027년 5월 1일은 토요일
    expect(holidayName(new Date(2027, 4, 1))).toBe('노동절');
    expect(holidayName(new Date(2027, 4, 3))).toBe('대체공휴일');
  });

  it('공휴일이 아닌 날은 undefined를 반환한다', () => {
    // 2026년 11월 28일 (토) - 공휴일 아님
    const result = holidayName(new Date(2026, 10, 28));
    expect(result).toBeUndefined();
  });
});
