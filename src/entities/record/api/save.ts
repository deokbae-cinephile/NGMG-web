/** 기록 저장·삭제와 연결이 없거나 신호가 약할 때의 저장 대기열 */
import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isUnreachable, removePhotos, supabase, UnreachableError, uploadPhoto } from '@/shared/api';
import type { AnglerRatings, FishCatch, MenuItem, PlaceRecord, RecordDetails, RecordGearSet, RecordPhoto } from '../model';
import { forEachLimit, OUTBOX_EVENT, outboxCount, outboxGet, outboxHas, outboxList, outboxPut, outboxRemove, photoFileKey, type OutboxItem } from '@/shared/lib';
import { SAVE_KEY } from '@/shared/ui';
import { itemPhotoPaths, ITEM_PHOTO_LIMIT, UPLOAD_LIMIT } from './shared';

export type RecordInput = RecordDetails & {
  id: string; // 폼을 열 때 만듭니다. 실패 후 다시 저장해도 기록이 중복되지 않습니다.
  /** 폼을 열 때의 수정 시각. 그 뒤 다른 사람이 고쳤으면 RecordConflictError를 던집니다. 새 기록은 null입니다. */
  base_updated_at: string | null;
  /** 다른 사람이 고쳤어도 덮어씁니다. */
  force?: boolean;
  /** 저장 대기열에 보일 이름 ('거문도 방파제 2026년 11월 7일') */
  label: string;
  place_id: string;
  event_id: string | null;
  visited_on: string;
  end_date: string;
  catches: string;
  memo: string;
  rating: number | null;
  angler_ratings: AnglerRatings;
  /** 혼자 다녀왔으면 그 조사, 함께면 null. (이 칸이 생기기 전에 기기에 남은 저장 대기 항목에는 없어 DB의 값을 그대로 둡니다.) */
  solo_angler?: string | null;
  gear_sets: RecordGearSet[];
  files: File[];
  removedPhotos: Pick<RecordPhoto, 'id' | 'storage_path'>[];
  nextPosition: number;
  /**
   * 앞선 저장이 올렸을 수 있는 새 사진의 경로. 대기 중이던 내용을 이어서 고칠 때만 있습니다.
   * 답을 받지 못했을 뿐 서버에는 저장됐을 수 있어, 그 뒤 뺀 사진을 서버에서도 지우는 데 씁니다.
   */
  triedPhotos?: string[];
  fish: FishInput[];
  removedFish: Pick<FishCatch, 'id' | 'photo_path' | 'extra_photo_paths'>[];
  menuItems: MenuInput[];
  removedMenu: Pick<MenuItem, 'id' | 'photo_path' | 'extra_photo_paths'>[];
};

/**
 * 한 칸(물고기·음식)의 사진: 남길 기존 사진 경로(keptPhotos, 순서대로)와 새로 올릴 파일(files). 합쳐서 5장까지이고 첫 장이 대표 사진입니다.
 * photo_path·extra_photo_paths는 폼을 열 때의 값으로, 빠진 사진 파일을 지우는 데 씁니다.
 */
type ItemPhotos = { keptPhotos: string[]; files: File[] };

/** 저장할 물고기 */
export type FishInput = Omit<FishCatch, 'photo_url' | 'photo_thumb_url' | 'extra_photos'> & ItemPhotos;

/** 저장할 메뉴 */
export type MenuInput = Omit<MenuItem, 'photo_url' | 'photo_thumb_url' | 'extra_photos'> & ItemPhotos;

/** DB 요청 하나를 기다리는 시간(ms). 넘으면 신호가 약한 것으로 보고 대기열에 넣습니다. */
const DB_LIMIT = 10_000;
/** 사진 한 장을 올리는 시간(ms). 느린 회선에서도 올라가도록 넉넉히 둡니다. */
const PHOTO_LIMIT = 60_000;

/** 새 기록 사진의 저장 경로. 크기·시각이 같은 사진(연속 촬영 등)끼리 덮어쓰지 않도록 이름과 순서도 넣습니다. */
export const recordPhotoPath = (recordId: string, file: File, position: number) => `${recordId}/${photoFileKey(file, position)}.jpg`;

/** 올렸지만 아직 기록 저장까지 끝나지 않은 사진의 경로. 다시 저장할 때 건너뛰어, 신호가 약해도 시도할 때마다 조금씩 나아갑니다. */
const uploaded = new Set<string>();

const upload = async (path: string, file: File, message: string) => {
  if (uploaded.has(path)) return;
  const { error } = await uploadPhoto(path, file, PHOTO_LIMIT);
  if (error) throw error instanceof UnreachableError ? error : new Error(`${message}: ${file.name}`);
  uploaded.add(path);
};

/** DB 요청 실패를 다시 보내면 되는 것(UnreachableError)과 거절된 것으로 나눕니다. */
const saveError = (status: number) => (isUnreachable(status) ? new UnreachableError('기록을 저장하지 못했습니다.') : new Error('기록을 저장하지 못했습니다.'));

/** 폼에서만 쓰는 사진 값을 뺀 DB 행 */
const rowOf = (input: object) => Object.fromEntries(Object.entries(input).filter(([key]) => !['keptPhotos', 'files'].includes(key)));

/** 새 사진을 올리고, 남길 사진과 합쳐 대표(photo_path)와 나머지(extra_photo_paths)로 나눕니다. 빠진 옛 사진 경로도 돌려줍니다. */
const placeItemPhotos = async (recordId: string, prefix: 'fish' | 'menu', item: ItemPhotos & { id: string; photo_path: string | null; extra_photo_paths?: string[] }, label: string) => {
  const { keptPhotos: kept, files } = item;
  const added: string[] = [];
  for (const [index, file] of files.entries()) {
    // 같은 저장 내용이면 같은 경로가 되어 다시 저장해도 중복되지 않습니다. 순서와 이름을 넣어, 크기·시각이 같은 사진끼리도 겹치지 않습니다.
    const path = `${recordId}/${prefix}-${item.id}-${photoFileKey(file, index)}.jpg`;
    await upload(path, file, `${label} 사진을 올리지 못했습니다`);
    added.push(path);
  }
  const all = [...new Set([...kept, ...added])].slice(0, ITEM_PHOTO_LIMIT);
  const stale = itemPhotoPaths(item).filter((path) => !all.includes(path));
  return { photo_path: all[0] ?? null, extra_photo_paths: all.slice(1), stale };
};

/** 물고기·음식 줄마다 새 사진을 올리고, DB에 저장할 줄(순서대로)과 저장한 뒤 지울 옛 사진 경로를 돌려줍니다. */
const uploadItems = async (kind: 'fish' | 'menu', label: string, recordId: string, items: (FishInput | MenuInput)[]) => {
  const rows: Record<string, unknown>[] = [];
  const stale: string[] = [];
  await forEachLimit(items, UPLOAD_LIMIT, async (input, position) => {
    const photos = await placeItemPhotos(recordId, kind, input, label);
    rows[position] = { ...rowOf(input), photo_path: photos.photo_path, extra_photo_paths: photos.extra_photo_paths, position };
    stale.push(...photos.stale); // 바꾸거나 지운 옛 사진
  });
  return { rows, stale };
};

/** 폼을 연 뒤 다른 사람이 같은 기록을 고쳤습니다. */
export class RecordConflictError extends Error {
  constructor(readonly updatedAt: string) {
    super('다른 사람이 이 기록을 먼저 고쳤습니다.');
  }
}

const saveRecord = async ({ files, removedPhotos, nextPosition, triedPhotos = [], fish, removedFish, menuItems, removedMenu, base_updated_at, force, label, ...values }: RecordInput) => {
  void label; // 대기열 표시용이라 저장하지 않습니다.
  // 사진을 올리기 전에 짧은 조회를 먼저 보냅니다. 신호가 약하면 여기서 바로 알고, 다른 사람이 고쳤는지도 봅니다.
  // 서비스 워커(public/sw.js)는 이 조회(select=updated_at)에 저장해 둔 응답을 쓰지 않습니다.
  if (!force) {
    const current = await supabase.from('records').select('updated_at').eq('id', values.id).retry(false).abortSignal(AbortSignal.timeout(DB_LIMIT)).maybeSingle();
    if (current.error) throw saveError(current.status);
    const updatedAt = (current.data as { updated_at?: string } | null)?.updated_at;
    if (base_updated_at && updatedAt && new Date(updatedAt).getTime() !== new Date(base_updated_at).getTime()) throw new RecordConflictError(updatedAt);
  }
  // 1) 새 사진 파일을 먼저 올립니다. 경로가 기록 id로 정해져 기록 줄이 없어도 올릴 수 있습니다.
  // 사진은 3장씩 함께 올립니다. 같은 파일·같은 순서는 같은 경로가 되어, 일부만 올라간 뒤 다시 저장해도 사진이 중복되지 않습니다.
  const photos: { storage_path: string; position: number }[] = [];
  await forEachLimit(files, UPLOAD_LIMIT, async (file, index) => {
    const path = recordPhotoPath(values.id, file, nextPosition + index);
    await upload(path, file, '사진을 올리지 못했습니다');
    photos.push({ storage_path: path, position: nextPosition + index });
  });
  const fishSaved = await uploadItems('fish', '물고기', values.id, fish);
  const menuSaved = await uploadItems('menu', '음식', values.id, menuItems);

  // 2) 기록·사진 줄·물고기·음식을 DB 함수 한 번(한 트랜잭션)으로 저장합니다. 실패하면 하나도 바뀌지 않고,
  // 다른 사람이 먼저 고쳤는지도 저장과 같은 순간에 다시 확인합니다(위의 확인은 사진을 올리기 전에 일찍 알리려는 것).
  const { error, status } = await supabase.rpc('save_record', {
    payload: values,
    base_updated_at,
    force: Boolean(force),
    removed_photo_ids: removedPhotos.map((photo) => photo.id),
    photos,
    fish: fishSaved.rows,
    removed_fish_ids: removedFish.map((item) => item.id),
    menu: menuSaved.rows,
    removed_menu_ids: removedMenu.map((item) => item.id),
  }).abortSignal(AbortSignal.timeout(DB_LIMIT));
  if (error) {
    if (error.message === 'record_conflict') throw new RecordConflictError(error.details);
    throw saveError(status);
  }
  // 앞선 저장이 이미 넣었을 수 있는 사진 가운데 이번에 없는 것(그 뒤 뺀 사진)의 줄을 지웁니다.
  const dropped = triedPhotos.filter((path) => !photos.some((photo) => photo.storage_path === path));
  if (dropped.length) {
    const cleaned = await supabase.from('record_photos').delete().eq('record_id', values.id).in('storage_path', dropped).abortSignal(AbortSignal.timeout(DB_LIMIT));
    if (cleaned.error) throw saveError(cleaned.status);
  }
  uploaded.forEach((path) => path.startsWith(`${values.id}/`) && uploaded.delete(path));

  // 3) 저장이 끝난 뒤에 빠진 사진 파일을 지웁니다. 저장에 실패하면 파일을 지우지 않아 남은 기록의 사진이 깨지지 않습니다.
  await removePhotos([
    ...removedPhotos.map((photo) => photo.storage_path),
    ...dropped,
    ...removedFish.flatMap(itemPhotoPaths),
    ...removedMenu.flatMap(itemPhotoPaths),
    ...fishSaved.stale,
    ...menuSaved.stale,
  ]);
};

const OUTBOX_KIND = 'record';

/** 대기열을 바로 올려 달라고 알리는 이벤트 */
const FLUSH_EVENT = 'ngmg:outbox-flush';

/** 연결이 없거나 신호가 약해 답을 받지 못하면 대기열에 넣습니다. queued면 아직 서버에 없고, 연결되면 useRecordOutbox가 올립니다. */
const saveOrQueue = async (input: RecordInput): Promise<{ queued: boolean }> => {
  const queue = async () => {
    await outboxPut({ id: input.id, kind: OUTBOX_KIND, label: input.label, payload: input, createdAt: new Date().toISOString() });
    return { queued: true };
  };
  if (!navigator.onLine) return queue();
  // 같은 기록이 대기 중이면 새 내용으로 바꿔 대기열에서 올립니다. 따로 저장하면 대기 중이던 옛 내용이 나중에 올라가 덮어쓸 수 있습니다.
  if (await outboxGet(input.id).catch(() => undefined)) {
    const result = await queue();
    if (flushing) again = true;
    else window.dispatchEvent(new Event(FLUSH_EVENT));
    return result;
  }
  try {
    await saveRecord(input);
    return { queued: false };
  } catch (error) {
    // 연결이 끊겼거나 답을 받지 못했으면 대기열로 옮깁니다. 저장은 같은 id·경로로 덮어쓰므로 일부 올라간 것이 있어도 다시 올려도 됩니다.
    if (error instanceof UnreachableError || (!navigator.onLine && !(error instanceof RecordConflictError))) return queue();
    throw error;
  }
};

export const useSaveRecord = () => {
  const client = useQueryClient();
  return useMutation({
    mutationKey: SAVE_KEY,
    mutationFn: saveOrQueue,
    onSettled: () => client.invalidateQueries({ queryKey: ['records'] }),
  });
};

/** 이 기록의 대기 중인 저장 내용. 읽는 중이면 undefined, 없으면 null입니다. */
export const usePendingSave = (id?: string) => {
  const [pending, setPending] = useState<RecordInput | null | undefined>(id ? undefined : null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void outboxGet<RecordInput>(id)
      .catch(() => undefined)
      .then((item) => alive && setPending(item?.payload ?? null));
    return () => {
      alive = false;
    };
  }, [id]);
  return pending;
};

let flushing = false;
/** 올리는 사이 새 내용이 들어왔는지. 끝나면 한 번 더 올립니다. */
let again = false;
/** 지금 올리는 중인 항목의 id. 이미 보내기 시작한 것은 지울 수 없습니다. */
let sending: string | null = null;

/**
 * 저장 대기 중인 기록. 앱을 열 때, 연결이 돌아올 때, 화면으로 돌아올 때 올립니다.
 * 오프라인에서 저장한 내용은 그 사이 다른 사람이 고쳤어도 덮어씁니다(저장한 사람이 의도한 내용).
 */
export const useRecordOutbox = () => {
  const client = useQueryClient();
  const [items, setItems] = useState<OutboxItem<RecordInput>[]>([]);
  const [error, setError] = useState('');

  const flush = useCallback(async () => {
    if (flushing || !navigator.onLine) return;
    flushing = true;
    // 한 항목이 계속 실패해도(예: 그 사이 장소가 지워짐) 뒤 항목은 이어서 올립니다.
    let failed = 0;
    let tried = 0;
    let weak = false;
    try {
      // 1분마다·화면에 돌아올 때마다 확인하므로, 비어 있으면 개수만 세고 끝냅니다(목록은 사진 파일까지 읽음).
      if (!(await outboxCount())) return;
      for (const item of await outboxList<RecordInput>(OUTBOX_KIND)) {
        sending = item.id;
        // 목록을 읽은 뒤 지우거나 다시 저장한 항목은 올리지 않습니다.
        if (!(await outboxHas(item).catch(() => true))) continue;
        tried += 1; // 중간에 실패해도 기록은 이미 서버에 바뀌었을 수 있습니다.
        try {
          await saveRecord({ ...item.payload, force: true });
          await outboxRemove(item);
        } catch (error) {
          // 신호가 약하면 뒤 항목도 올라가지 않으므로 멈추고 다음에 다시 합니다.
          if (error instanceof UnreachableError) {
            weak = true;
            break;
          }
          failed += 1;
        }
      }
    } catch {
      failed += 1; // 기기 저장소를 읽지 못했습니다.
    } finally {
      setError(weak ? '신호가 약해 아직 올리지 못했습니다. 잠시 뒤 다시 시도합니다.' : failed ? `저장 대기 중인 기록 ${failed}건을 올리지 못했습니다. 잠시 뒤 다시 시도합니다.` : '');
      flushing = false;
      sending = null;
      // 올리기를 시도한 기록이 있을 때만 목록을 다시 받습니다. (대기열이 비어도 1분마다·화면에 돌아올 때마다 확인하므로, 늘 다시 받으면 모든 기록 조회가 반복됩니다)
      if (tried) void client.invalidateQueries({ queryKey: ['records'] });
      if (again) {
        again = false;
        window.dispatchEvent(new Event(FLUSH_EVENT));
      }
    }
  }, [client]);

  useEffect(() => {
    let alive = true;
    const load = () => void outboxList<RecordInput>(OUTBOX_KIND).then((list) => alive && setItems(list)).catch(() => undefined);
    const onVisible = () => document.visibilityState === 'visible' && void flush();
    const onOnline = () => void flush();
    load();
    const first = window.setTimeout(() => void flush(), 0); // 첫 화면을 그린 뒤 올립니다.
    window.addEventListener(OUTBOX_EVENT, load);
    window.addEventListener('online', onOnline);
    window.addEventListener(FLUSH_EVENT, onOnline);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => void flush(), 60_000);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_EVENT, load);
      window.removeEventListener('online', onOnline);
      window.removeEventListener(FLUSH_EVENT, onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
      window.clearTimeout(first);
    };
  }, [flush]);

  /** 대기 중인 저장을 올리지 않고 버립니다. 이미 서버에 있는 기록은 그대로 남습니다. */
  const discard = useCallback(async (item: OutboxItem<RecordInput>) => {
    if (sending === item.id) return setError('지금 올리는 중이라 지울 수 없습니다. 잠시 뒤 다시 눌러 주세요.');
    try {
      await outboxRemove(item);
      setError(''); // 남은 건수가 달라져 앞의 실패 안내는 맞지 않습니다. 다음에 올릴 때 다시 알립니다.
    } catch {
      setError('저장 대기 중인 기록을 지우지 못했습니다. 다시 눌러 주세요.');
    }
  }, []);

  return { items, error, flush, discard };
};

const deleteRecord = async (record: PlaceRecord) => {
  // 기록을 먼저 지웁니다. 삭제에 실패했을 때 남은 기록의 사진이 깨지지 않습니다.
  const { error } = await supabase.from('records').delete().eq('id', record.id);
  if (error) throw new Error('기록을 삭제하지 못했습니다.');
  // 대기 중인 수정이 남아 있으면 나중에 올라가며 지운 기록을 되살리므로 함께 지웁니다.
  const waiting = await outboxGet(record.id).catch(() => undefined);
  if (waiting) await outboxRemove(waiting);
  await removePhotos([...record.photos.map((photo) => photo.storage_path), ...record.fish.flatMap(itemPhotoPaths), ...record.menu_items.flatMap(itemPhotoPaths)]);
};

export const useDeleteRecord = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteRecord,
    onSuccess: () => client.invalidateQueries({ queryKey: ['records'] }),
  });
};

/** 하루의 기록 순서를 바꿉니다. ids는 바뀐 순서(먼저 할 것부터)이고, 차례대로 0, 1, 2…를 day_order로 저장합니다. */
export const useReorderRecords = () => {
  const client = useQueryClient();
  return useMutation({
    // 한 번의 요청(한 트랜잭션)으로 저장해, 실패하면 하나도 바뀌지 않습니다.
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.rpc('reorder_records', { ids });
      if (error) throw new Error('기록 순서를 바꾸지 못했습니다. 다시 눌러 주세요.');
    },
    // 순서는 하루 목록에서만 씁니다. 통계·도감·평점은 다시 읽지 않습니다.
    onSettled: () => client.invalidateQueries({ queryKey: ['records', 'day'] }),
  });
};
