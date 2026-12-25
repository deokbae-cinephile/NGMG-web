import { recordPhotoPath, type PlaceRecord, type RecordInput } from '@/entities/record';

/** 앞선 저장이 서버에 올렸을 수 있는 새 사진의 경로 */
export const triedPhotos = (pending: RecordInput) => [
  ...new Set([...(pending.triedPhotos ?? []), ...pending.files.map((file, index) => recordPhotoPath(pending.id, file, pending.nextPosition + index))]),
];

/**
 * 폼을 열 기록: 서버에서 읽은 기록에 아직 올리지 않은 내용을 덮은 것입니다.
 * 이어서 고친 내용이 앞서 고친 내용을 통째로 바꿔 없애지 않게 합니다. 새로 고른 사진 파일은 폼이 pending에서 따로 꺼냅니다.
 */
export const withPending = (record: PlaceRecord, pending: RecordInput): PlaceRecord => {
  // 앞선 저장이 서버에 들어갔는데 답만 못 받았으면, 그때의 새 사진이 서버 기록에도 있습니다. 파일로 다시 보이므로 여기서는 뺍니다.
  const hidden = new Set([...triedPhotos(pending), ...pending.removedPhotos.map((photo) => photo.storage_path)]);
  const { people, companions, gear, rig, bait, weather, tide, wind, water_temp, menu, price } = pending;
  const { event_id, visited_on, end_date, catches, memo, rating, angler_ratings, gear_sets } = pending;
  return {
    ...record,
    ...{ people, companions, gear, rig, bait, weather, tide, wind, water_temp, menu, price },
    ...{ event_id, visited_on, end_date, catches, memo, rating, angler_ratings, gear_sets },
    solo_angler: pending.solo_angler === undefined ? record.solo_angler : pending.solo_angler,
    photos: record.photos.filter((photo) => !hidden.has(photo.storage_path)),
    fish: pending.fish,
    menu_items: pending.menuItems,
  };
};

/** 물고기·음식 한 칸의 사진: 남기기로 한 사진(서버 기록에서 주소를 찾음)과 새로 고른 파일 */
export const pendingPhotos = (record: PlaceRecord, item: RecordInput['fish'][number] | RecordInput['menuItems'][number]) => {
  const urls = new Map(
    [...record.fish, ...record.menu_items].flatMap((saved) => [
      ...(saved.photo_path ? [[saved.photo_path, saved.photo_thumb_url ?? saved.photo_url] as const] : []),
      ...(saved.extra_photos ?? []).map((photo) => [photo.path, photo.thumb ?? photo.url] as const),
    ]),
  );
  return { photos: item.keptPhotos.map((path) => ({ path, url: urls.get(path) })), files: item.files };
};

/** 서버에 있을 수 있는 줄 가운데 이번에 남기지 않은 것. 앞선 저장에서 뺀 줄과, 앞선 저장이 넣었을 수 있는 줄도 봅니다. */
export const removedItems = <T extends { id: string }>(kept: { id: string }[], ...lists: (T[] | undefined)[]) => {
  const seen = new Set(kept.map((item) => item.id));
  return lists.flatMap((list) => list ?? []).filter((item) => !seen.has(item.id) && seen.add(item.id));
};
