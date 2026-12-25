import { describe, expect, it } from 'vitest';
import { recordPhotoPath, type PlaceRecord, type RecordInput } from '@/entities/record';
import { pendingPhotos, removedItems, triedPhotos, withPending } from './pending';

const details = { people: null, companions: '', gear: '', rig: '', bait: '', weather: '', tide: '', wind: '', water_temp: '', menu: '', price: null };
const fish = (id: string, photo_path: string | null = null) => ({ id, angler: '김 조사', species: '감성돔', length_cm: 30, photo_path, extra_photo_paths: [], position: 0 });
const record: PlaceRecord = {
  ...details, id: 'r1', place_id: 'p1', visited_on: '2026-11-01', end_date: '2026-11-01', catches: '', memo: '서버 메모', rating: null, event_id: null,
  place: { id: 'p1', name: '방파제', kind: 'fishing' }, gear_sets: [], angler_ratings: {}, solo_angler: '류 조사', updated_at: '2026-11-01T00:00:00Z',
  photos: [{ id: 'a', storage_path: 'r1/a.jpg', position: 0, url: 'a' }, { id: 'b', storage_path: 'r1/b.jpg', position: 1, url: 'b' }],
  fish: [{ ...fish('f1', 'r1/f1.jpg'), photo_url: 'f1' }], menu_items: [],
};
const file = new File(['x'], '새 사진.jpg', { lastModified: 1 });
const pending: RecordInput = {
  ...details, id: 'r1', base_updated_at: null, label: '', place_id: 'p1', event_id: null, visited_on: '2026-11-02', end_date: '2026-11-02', catches: '', memo: '대기 메모',
  rating: null, angler_ratings: { '김 조사': 4 }, gear_sets: [], files: [file], nextPosition: 2,
  removedPhotos: [{ id: 'a', storage_path: 'r1/a.jpg' }],
  fish: [{ ...fish('f1', 'r1/f1.jpg'), keptPhotos: ['r1/f1.jpg'], files: [file] }], removedFish: [], menuItems: [], removedMenu: [],
};

describe('저장 대기 내용을 이어서 고치기', () => {
  it('대기 중인 값으로 열고, 대기 항목에 없는 값은 서버 값을 둔다', () => {
    const opened = withPending(record, pending);
    expect(opened).toMatchObject({ memo: '대기 메모', visited_on: '2026-11-02', angler_ratings: { '김 조사': 4 }, solo_angler: '류 조사', updated_at: record.updated_at });
    expect(opened.photos.map((photo) => photo.id)).toEqual(['b']);
  });

  it('답만 못 받고 서버에 저장된 새 사진은 파일로 이미 보이므로 두 번 보이지 않는다', () => {
    const path = recordPhotoPath('r1', file, 2);
    const saved = { ...record, photos: [...record.photos, { id: 'c', storage_path: path, position: 2, url: 'c' }] };
    expect(triedPhotos(pending)).toEqual([path]);
    expect(withPending(saved, pending).photos.map((photo) => photo.id)).toEqual(['b']);
  });

  it('세 번째로 고쳐도 첫 저장이 올렸을 수 있는 사진을 기억한다', () => {
    expect(triedPhotos({ ...pending, files: [], triedPhotos: ['r1/old.jpg'] })).toEqual(['r1/old.jpg']);
  });

  it('칸의 남긴 사진은 서버 기록의 주소로, 새 사진은 파일로 보인다', () => {
    expect(pendingPhotos(record, pending.fish[0]!)).toEqual({ photos: [{ path: 'r1/f1.jpg', url: 'f1' }], files: [file] });
  });

  it('앞선 저장에서 뺀 줄과 이번에 뺀 줄을 한 번씩만 지운다', () => {
    expect(removedItems([{ id: 'f3' }], [fish('f1'), fish('f2')], [fish('f1')], [fish('f3'), fish('f4')]).map((item) => item.id)).toEqual(['f1', 'f2', 'f4']);
  });
});
