import { describe, it, expect } from 'vitest';
import {
  fishLabel,
  cleanKeyword,
  recordSearchFilter,
  summarizeRecords,
  formatMenu,
  ratersOf,
  averageRating,
  formatRating,
  combinedRating,
  isPartialRating,
  missingRaters,
  ratingDetail,
  pendingRatingText,
  pendingRating,
} from '@/entities/record/model';
import { ANGLERS } from '@/shared/api';

// test-only type for pendingRating
type PendingRatingRecord = {
  solo_angler?: string | null;
  angler_ratings?: Record<string, number>;
  menu_items?: Array<{ angler_ratings?: Record<string, number> }>;
};

describe('fishLabel', () => {
  it('어종과 길이를 포맷한다', () => {
    expect(fishLabel({ species: '감성돔', length_cm: 38.5 })).toBe('감성돔 38.5cm');
  });

  it('어종이 없으면 "물고기"로 표시한다', () => {
    const fish = { species: null as unknown as string, length_cm: 20 };
    expect(fishLabel(fish)).toBe('물고기 20cm');
  });
});

describe('cleanKeyword', () => {
  it('특수 문자를 공백으로 변환하고 trim 한다', () => {
    expect(cleanKeyword('test"_%')).toBe('test');
  });

  it('trim 후 반환한다', () => {
    expect(cleanKeyword('  test  ')).toBe('test');
  });
});

describe('recordSearchFilter', () => {
  it('검색어와 ID 목록을 조합한다', () => {
    const result = recordSearchFilter('test', ['id1', 'id2'], ['place1']);
    expect(result).toContain('catches.ilike."%test%"');
    expect(result).toContain('id.in.(id1,id2)');
    expect(result).toContain('place_id.in.(place1)');
  });

  it('ID 목록이 없으면 검색어만 포함한다', () => {
    const result = recordSearchFilter('test');
    expect(result).toContain('catches.ilike."%test%"');
    expect(result).not.toContain('in.');
  });
});

describe('summarizeRecords', () => {
  it('기록 수, 평균 평점, 마지막 방문일을 반환한다', () => {
    const records: { visited_on: string; rating: number[] | null }[] = [
      { visited_on: '2026-11-01', rating: [4] },
      { visited_on: '2026-11-15', rating: [5] },
    ];
    const result = summarizeRecords(records as Parameters<typeof summarizeRecords>[0]);
    expect(result.count).toBe(2);
    expect(result.averageRating).toBe(4.5);
    expect(result.lastVisited).toBe('2026-11-15');
  });

  it('평점이 없으면 averageRating은 null이다', () => {
    const records: { visited_on: string; rating: number[] | null }[] = [
      { visited_on: '2026-11-01', rating: null },
    ];
    const result = summarizeRecords(records as Parameters<typeof summarizeRecords>[0]);
    expect(result.averageRating).toBeNull();
  });

  it('빈 배열은 count 0, averageRating null, lastVisited null을 반환한다', () => {
    const result = summarizeRecords([]);
    expect(result).toEqual({ count: 0, averageRating: null, lastVisited: null });
  });
});

describe('formatMenu', () => {
  it('메뉴 항목을 포맷한다', () => {
    const items: { name: string; price: string }[] = [{ name: '회', price: '15000' }, { name: '해파리무침', price: '7000' }];
    const result = formatMenu(items);
    expect(result).toBe('회 15000원 / 해파리무침 7000원');
  });

  it('가격이 없는 메뉴는 가격 없이 표시한다', () => {
    const items: { name: string; price: string }[] = [{ name: '특식', price: '' }];
    const result = formatMenu(items);
    expect(result).toBe('특식');
  });

  it('빈 이름의 메뉴는 필터링된다', () => {
    const items: { name: string; price: string }[] = [{ name: '  ', price: '1000' }, { name: '회', price: '15000' }];
    const result = formatMenu(items);
    expect(result).toBe('회 15000원');
  });

  it('빈 배열은 빈 문자열을 반환한다', () => {
    expect(formatMenu([])).toBe('');
  });
});

describe('ratersOf', () => {
  it('혼자 다녀온 경우 그 사람만 반환한다', () => {
    expect(ratersOf('김 조사')).toEqual(['김 조사']);
  });

  it('동행자가 있으면 모든 조사 목록을 반환한다', () => {
    expect(ratersOf()).toEqual(ANGLERS);
  });
});

describe('averageRating', () => {
  it('평점의 평균을 계산한다', () => {
    expect(averageRating([4, 5])).toBe(4.5);
  });

  it('빈 배열은 undefined를 반환한다', () => {
    expect(averageRating([])).toBeUndefined();
  });
});

describe('formatRating', () => {
  it('평점을 "N점" 형식으로 표시한다', () => {
    expect(formatRating(4.5)).toBe('4.5점');
  });
});

describe('combinedRating', () => {
  it('모든 사람이 평점을 주면 평균을 반환한다', () => {
    const ratings = { '김 조사': 4, '류 조사': 5 };
    expect(combinedRating(ratings, ANGLERS)).toBe(4.5);
  });

  it('아직 모든 사람이 평점을 주지 않으면 null을 반환한다', () => {
    const ratings = { '김 조사': 4 };
    expect(combinedRating(ratings, ANGLERS)).toBeNull();
  });
});

describe('isPartialRating', () => {
  it('일부만 평점을 주면 true를 반환한다', () => {
    const ratings = { '김 조사': 4 };
    expect(isPartialRating(ratings, ANGLERS)).toBe(true);
  });

  it('모든 사람이 평점을 주면 false를 반환한다', () => {
    const ratings = { '김 조사': 4, '류 조사': 5 };
    expect(isPartialRating(ratings, ANGLERS)).toBe(false);
  });

  it('평점이 없으면 false를 반환한다', () => {
    expect(isPartialRating({}, ANGLERS)).toBe(false);
  });
});

describe('missingRaters', () => {
  it('평점을 주지 않은 사람만 반환한다', () => {
    const ratings = { '김 조사': 4 };
    expect(missingRaters(ratings, ANGLERS)).toEqual(['류 조사']);
  });
});

describe('ratingDetail', () => {
  it('평점 있는 사람만 포맷한다', () => {
    const ratings = { '김 조사': 4, '류 조사': 5 };
    expect(ratingDetail(ratings)).toBe('김 조사 4점 / 류 조사 5점');
  });
});

describe('pendingRatingText', () => {
  it('평점을 기다리는 사람의 이름과 현재 평점을 표시한다', () => {
    const ratings = { '김 조사': 4 };
    expect(pendingRatingText(ratings)).toContain('평점을 기다리는 중');
    expect(pendingRatingText(ratings)).toContain('4점');
  });
});

describe('pendingRating', () => {
  it('부분 평점이 있으면 true를 반환한다', () => {
    const record: PendingRatingRecord = {
      solo_angler: null,
      angler_ratings: { '김 조사': 4 },
      menu_items: [],
    };
    expect(pendingRating(record)).toBe(true);
  });

  it('모든 사람이 평점을 주면 false를 반환한다', () => {
    const record: PendingRatingRecord = {
      solo_angler: null,
      angler_ratings: { '김 조사': 4, '류 조사': 5 },
      menu_items: [],
    };
    expect(pendingRating(record)).toBe(false);
  });

  it('혼자 다녀온 기록은 기다리지 않는다', () => {
    const record: PendingRatingRecord = {
      solo_angler: '김 조사',
      angler_ratings: { '김 조사': 4 },
      menu_items: [],
    };
    expect(pendingRating(record)).toBe(false);
  });

  it('메뉴 항목에 부분 평점이 있으면 true를 반환한다', () => {
    const record: PendingRatingRecord = {
      solo_angler: null,
      angler_ratings: {},
      menu_items: [{ angler_ratings: { '김 조사': 4 } }],
    };
    expect(pendingRating(record)).toBe(true);
  });
});
