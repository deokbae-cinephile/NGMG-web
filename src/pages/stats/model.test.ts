import { describe, it, expect } from 'vitest';
import { withThisYear } from './model';

describe('withThisYear', () => {
  it('빈 배열이면 올해만 반환한다', () => {
    const result = withThisYear([]);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(new Date().getFullYear());
  });

  it('기본 인자(빈 배열)로 호출하면 올해만 반환한다', () => {
    const result = withThisYear();
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(new Date().getFullYear());
  });

  it('이미 있는 올해가 중복되지 않는다', () => {
    const thisYear = new Date().getFullYear();
    const result = withThisYear([thisYear, 2020]);
    expect(result.filter((y) => y === thisYear)).toHaveLength(1);
  });

  it('최근 순(내림차순)으로 정렬한다', () => {
    const thisYear = new Date().getFullYear();
    const result = withThisYear([2020, 2023, 2025]);
    expect(result).toEqual([thisYear, 2025, 2023, 2020]);
  });

  it('여러 해가 있으면 내림차순으로 정렬한다', () => {
    const thisYear = new Date().getFullYear();
    const result = withThisYear([2018, 2019, 2022, 2024]);
    expect(result).toEqual([thisYear, 2024, 2022, 2019, 2018]);
  });
});