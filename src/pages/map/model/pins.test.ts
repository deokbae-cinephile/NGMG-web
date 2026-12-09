import { describe, it, expect } from 'vitest';
import { pinOffsets, clusterStyle } from './pins';
import type { Place } from '@/shared/api';

describe('pinOffsets', () => {
  const mockPlace = (id: string, latitude: number, longitude: number): Place =>
    ({ id, name: 'test', kind: 'fishing' as const, latitude, longitude } as Place);

  it('장소가 하나면 오프셋이 0이다', () => {
    const places = [mockPlace('p1', 37.5, 127.1)];
    const result = pinOffsets(places);
    expect(result.get('p1')).toBe(0);
  });

  it('같은 좌표에 두 장소가 있으면 나란히 배치한다(-23, +23)', () => {
    const places = [mockPlace('p1', 37.5, 127.1), mockPlace('p2', 37.5, 127.1)];
    const result = pinOffsets(places);
    expect(result.get('p1')).toBe(-23);
    expect(result.get('p2')).toBe(23);
  });

  it('같은 좌표에 세 장소가 있으면 중앙이 0이다', () => {
    const places = [mockPlace('p1', 37.5, 127.1), mockPlace('p2', 37.5, 127.1), mockPlace('p3', 37.5, 127.1)];
    const result = pinOffsets(places);
    expect(result.get('p1')).toBe(-46);
    expect(result.get('p2')).toBe(0);
    expect(result.get('p3')).toBe(46);
  });

  it('다른 좌표의 장소는 각각 그룹을 이루지 않아 모두 0이다', () => {
    const places = [mockPlace('p1', 37.5, 127.1), mockPlace('p2', 37.6, 127.2)];
    const result = pinOffsets(places);
    expect(result.get('p1')).toBe(0);
    expect(result.get('p2')).toBe(0);
  });

  it('좌표가 비슷해도 4decimal에서 다르면 다른 그룹이다', () => {
    const places = [mockPlace('p1', 37.5123, 127.1), mockPlace('p2', 37.5124, 127.1)];
    const result = pinOffsets(places);
    expect(result.get('p1')).toBe(0);
    expect(result.get('p2')).toBe(0);
  });
});

describe('clusterStyle', () => {
  it('낚시 분류는 라이트 모드에서 검은색 배경을 반환한다', () => {
    const style = clusterStyle('fishing' as const, false);
    expect(style.background).toBe('#0a0a0a');
    expect(style.color).toBe('#fafafa');
    expect(style.width).toBe('64px');
    expect(style.height).toBe('36px');
  });

  it('다크 모드에서는 반대되는 색상을 반환한다', () => {
    const style = clusterStyle('fishing' as const, true);
    expect(style.background).toBe('#121212');
    expect(style.color).toBe('#f2f2f2');
  });

  it('맛집 분류는 라이트 모드에서 흰색 배경을 가진다', () => {
    const style = clusterStyle('restaurant' as const, false);
    expect(style.background).toBe('#fafafa');
    expect(style.color).toBe('#0a0a0a');
  });

  it('border는 2px solid이며 dark에 따라 색이 다르다', () => {
    const light = clusterStyle('fishing' as const, false);
    const dark = clusterStyle('fishing' as const, true);
    expect(light.border).toBe('2px solid #0a0a0a');
    expect(dark.border).toBe('2px solid #f2f2f2');
  });

  it('기타_분류도 동일한 스타일 형식을 가진다', () => {
    const style = clusterStyle('etc' as const, false);
    expect(style).toHaveProperty('background');
    expect(style).toHaveProperty('color');
    expect(style).toHaveProperty('borderRadius', '18px');
  });
});