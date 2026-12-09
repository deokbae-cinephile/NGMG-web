import { describe, it, expect } from 'vitest';
import { toMenuEntry } from './model';
import type { DexMenu } from '@/entities/record';

const mockDex = (overrides: Partial<DexMenu> = {}): DexMenu => ({
  name: '테스트메뉴',
  count: 5,
  price: 12000,
  price_change: 500,
  rating: 4.2,
  photo_path: '/photos/test.jpg',
  angler_ratings_newest: [{ '김 조사': 4, '류 조사': 5 }],
  latest_id: 'record-123',
  latest_visited_on: '2026-12-01',
  place_name: '무악재역',
  ...overrides,
});

describe('toMenuEntry', () => {
  it('기본 필드를 올바르게 변환한다', () => {
    const row = mockDex();
    const result = toMenuEntry(row);
    expect(result.name).toBe('테스트메뉴');
    expect(result.count).toBe(5);
    expect(result.price).toBe(12000);
    expect(result.priceChange).toBe(500);
  });

  it('rating이 null이면 그대로 반환한다', () => {
    const row = mockDex({ rating: null });
    const result = toMenuEntry(row);
    expect(result.rating).toBeNull();
  });

  it('rating이 number이면 Number()로 변환한다', () => {
    const row = mockDex({ rating: 3.7 });
    const result = toMenuEntry(row);
    expect(result.rating).toBe(3.7);
  });

  it('photo_path가 null이면 undefined로 변환한다', () => {
    const row = mockDex({ photo_path: null });
    const result = toMenuEntry(row);
    expect(result.photoPath).toBeUndefined();
  });

  it('photo_path가 있으면 그대로 사용한다', () => {
    const row = mockDex({ photo_path: '/photos/test.jpg' });
    const result = toMenuEntry(row);
    expect(result.photoPath).toBe('/photos/test.jpg');
  });

  it('latest 필드를 올바르게 변환한다', () => {
    const row = mockDex();
    const result = toMenuEntry(row);
    expect(result.latest.id).toBe('record-123');
    expect(result.latest.record.visited_on).toBe('2026-12-01');
    expect(result.latest.record.place.name).toBe('무악재역');
  });

  it('angler_ratings_newest에 대기 평점이 없으면 빈 문자열', () => {
    const row = mockDex({ angler_ratings_newest: [] });
    const result = toMenuEntry(row);
    expect(result.pending).toBe('');
  });

  it('한 사람만 평점을 주면 대기 문구를 반환한다', () => {
    const row = mockDex({ angler_ratings_newest: [{ '김 조사': 4 }] });
    const result = toMenuEntry(row);
    expect(result.pending).toContain('평점을 기다리는 중');
  });

  it('price_change가 null이면 그대로 반환한다', () => {
    const row = mockDex({ price_change: null });
    const result = toMenuEntry(row);
    expect(result.priceChange).toBeNull();
  });

  it('price가 null이면 그대로 반환한다', () => {
    const row = mockDex({ price: null });
    const result = toMenuEntry(row);
    expect(result.price).toBeNull();
  });
});