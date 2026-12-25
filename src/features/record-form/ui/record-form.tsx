import { type ChangeEvent, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ANGLERS, averageRating, combinedRating, formatMenu, isPartialRating, MAX_PHOTOS, ratersOf, RECORD_FIELDS, RecordConflictError, useDeleteRecord, usePendingSave, useSaveRecord, WEATHER_STATES, type RecordInput, type PlaceRecord, type RecordDetails, type RecordPhoto } from '@/entities/record';
import type { Place } from '@/shared/api';
import { fileKey, formatDate, toDateKey, useSubmitLock } from '@/shared/lib';
import { ErrorText, Field, IconButton, RemovablePhoto, TextareaField } from '@/shared/ui';
import { pendingPhotos, removedItems, triedPhotos, withPending } from '../model/pending';
import { AnglerRatingFields, toDraft, toRatings, type RatingDraft } from './angler-rating-fields';
import { fishError, FishFieldset, type FishDraft } from './fish-fieldset';
import { menuRowError, MenuFieldset, newMenuRow, type MenuRow } from './menu-fieldset';

type TextValues = Record<Exclude<keyof RecordDetails, 'people' | 'price'>, string>;
type Values = TextValues & { visited_on: string; end_date: string; memo: string };
type Props = {
  place: Pick<Place, 'id' | 'name' | 'kind'>;
  record?: PlaceRecord;
  date?: string;
  endDate?: string;
  eventId?: string;
  onDone: () => void;
};

const TEXT_FIELDS: (keyof TextValues)[] = ['companions', 'gear', 'rig', 'bait', 'weather', 'tide', 'wind', 'water_temp', 'menu'];

/** 메뉴 평점: 두 사람 평균, 혼자 다녀왔으면 그 사람의 평점. 조사별 평점을 하나도 안 줬으면 예전에 남긴 평점을 그대로 씁니다. */
const itemRating = (row: MenuRow, raters: readonly string[]) => {
  const given = toRatings(row.ratings, raters);
  return combinedRating(given, raters) ?? (Object.keys(given).length ? null : row.legacyRating);
};

/**
 * 맛집 기록 평점: 평점이 정해진 메뉴들의 평균. 함께 다녀왔는데 한 사람만 평점을 준 메뉴가 있으면 비워 둡니다(null).
 * 평점을 준 메뉴가 하나도 없으면 undefined를 돌려 예전에 기록에 남긴 평점을 쓰게 합니다.
 */
const restaurantRating = (rows: MenuRow[], raters: readonly string[]) => {
  if (rows.some((row) => isPartialRating(toRatings(row.ratings, raters), raters))) return null;
  return averageRating(rows.flatMap((row) => itemRating(row, raters) ?? []));
};

/** 다녀온 사람: 함께(null) 또는 한 사람만 */
const VISITORS = [{ value: null, label: '함께' }, ...ANGLERS.map((angler) => ({ value: angler, label: `${angler} 혼자` }))];

/** 이 기록이 저장 대기 중이면 그 내용으로 폼을 엽니다. 기기에서 읽는 아주 짧은 동안만 비어 있습니다. */
export const RecordForm = (props: Props) => {
  const pending = usePendingSave(props.record?.id);
  return pending === undefined ? null : <RecordFields {...props} pending={pending} />;
};

const RecordFields = ({ place, record: saved, date, endDate, eventId, onDone, pending }: Props & { pending: RecordInput | null }) => {
  const kind = place.kind;
  // saved는 서버에서 읽은 기록, record는 여기에 아직 올리지 않은 내용을 덮은 것입니다.
  const [record] = useState(() => (saved && pending ? withPending(saved, pending) : saved));
  const { register, handleSubmit, setValue, getValues, formState: { errors } } = useForm<Values>({
    defaultValues: {
      visited_on: record?.visited_on ?? date ?? toDateKey(new Date()),
      end_date: record?.end_date ?? endDate ?? date ?? toDateKey(new Date()),
      memo: record?.memo ?? '',
      ...Object.fromEntries(TEXT_FIELDS.map((name) => [name, record?.[name] ?? ''])),
    },
  });
  const [id] = useState(() => record?.id ?? crypto.randomUUID());
  const [files, setFiles] = useState<File[]>(() => pending?.files ?? []);
  const [removed, setRemoved] = useState<RecordPhoto[]>([]);
  const [fish, setFish] = useState<FishDraft[]>(() =>
    (record?.fish ?? []).map((item, index) => ({
      id: item.id,
      angler: item.angler,
      species: item.species,
      length: String(item.length_cm),
      photo_path: item.photo_path,
      extra_photo_paths: item.extra_photo_paths ?? [],
      photos: [
        ...(item.photo_path ? [{ path: item.photo_path, url: item.photo_thumb_url ?? item.photo_url }] : []),
        ...(item.extra_photos ?? []).map((photo) => ({ path: photo.path, url: photo.thumb ?? photo.url })),
      ],
      files: [],
      ...(saved && pending?.fish[index] ? pendingPhotos(saved, pending.fish[index]) : {}),
    })),
  );
  const [checkedFish, setCheckedFish] = useState(false);
  const [menu, setMenu] = useState<MenuRow[]>(() => (record?.menu_items.length
      ? record.menu_items.map((item, index) => ({ ...newMenuRow(item), ...(saved && pending?.menuItems[index] ? pendingPhotos(saved, pending.menuItems[index]) : {}) }))
      : [newMenuRow()]));
  const [checkedMenu, setCheckedMenu] = useState(false);
  // 조사별 평점이 생기기 전에 남긴 평점입니다. 조사별 평점을 주면 그쪽을 씁니다.
  const [legacyRating] = useState(() =>
    record && !Object.keys(record.angler_ratings ?? {}).length && !record.menu_items.some((item) => Object.keys(item.angler_ratings ?? {}).length) ? record.rating : null,
  );
  const [ratings, setRatings] = useState<RatingDraft>(() => toDraft(record?.angler_ratings));
  // 혼자 다녀온 기록은 그 사람의 평점만 받아 바로 평점으로 정합니다(사용자 요청). 함께면 null입니다.
  const [solo, setSolo] = useState<string | null>(record?.solo_angler ?? null);
  const raters = ratersOf(solo);
  const lock = useSubmitLock();
  const save = useSaveRecord();
  const remove = useDeleteRecord();

  const kept = (record?.photos ?? []).filter((photo) => !removed.includes(photo));
  const left = MAX_PHOTOS - kept.length;
  const tooMany = files.length > left;
  const fields = RECORD_FIELDS[kind];
  const used = new Set<keyof TextValues>([...fields.map((field) => field.name), ...(kind === 'fishing' ? (['weather'] as const) : [])]);
  // 예전에 자유롭게 적은 날씨도 고를 수 있게 목록에 남겨 둡니다.
  const weatherOptions = record?.weather && !WEATHER_STATES.includes(record.weather) ? [record.weather, ...WEATHER_STATES] : WEATHER_STATES;

  const submit = handleSubmit((values) => {
    const keptFish = kind === 'fishing' ? fish : [];
    setCheckedFish(true);
    if (keptFish.some((item) => fishError(item))) return;
    setCheckedMenu(true);
    if (kind === 'restaurant' && menu.some((row) => menuRowError(row, raters))) return;
    const keptMenu = kind === 'restaurant' ? menu.filter((row) => row.name.trim()) : [];
    // 평점은 다녀온 사람의 것만 남깁니다. 혼자로 바꿔 숨은 칸의 평점은 저장하지 않습니다.
    const anglerRatings = toRatings(ratings, raters);
    const menuRating = restaurantRating(keptMenu, raters);
    // isPending은 다음 렌더에야 바뀌어 빠른 연속 클릭을 못 막으므로 ref로 바로 잠급니다.
    // 두 번째 저장은 같은 base_updated_at으로 충돌 검사를 해 가짜 '먼저 고쳤습니다' 안내가 뜰 수 있습니다.
    if (tooMany || !lock.tryLock()) return;
    const { unlock } = lock;
    const input: RecordInput = {
        id,
        base_updated_at: record?.updated_at ?? null,
        // 대기 중이던 내용은 그 사이 다른 사람이 고쳤어도 덮어씁니다. 이어서 고친 것도 같습니다.
        ...(pending ? { force: true, triedPhotos: triedPhotos(pending) } : {}),
        label: `${place.name} ${formatDate(values.visited_on)}`,
        place_id: place.id,
        event_id: record?.event_id ?? eventId ?? null,
        visited_on: values.visited_on,
        // 맛집은 하루 방문이라 종료 날짜를 받지 않고 시작 날짜와 같게 둡니다.
        end_date: kind === 'restaurant' ? values.visited_on : values.end_date || values.visited_on,
        catches: record?.catches ?? '', // 조과는 잡은 물고기로 대신합니다. 예전에 적은 값은 지우지 않습니다.
        memo: values.memo,
        rating: kind === 'restaurant' ? (menuRating === undefined ? legacyRating : menuRating) : (combinedRating(anglerRatings, raters) ?? (Object.keys(anglerRatings).length ? null : legacyRating)),
        angler_ratings: kind === 'restaurant' ? {} : anglerRatings,
        solo_angler: solo,
        gear_sets: record?.gear_sets ?? [], // 장비 세트는 더 받지 않고 예전 값은 그대로 둡니다.
        people: record?.people ?? null, // 지금은 입력받지 않아도 예전에 남긴 값은 지우지 않습니다.
        price: kind === 'restaurant' ? (record?.price ?? null) : null, // 합계는 보여 주지 않지만 예전에 남긴 값은 지우지 않습니다.
        ...(Object.fromEntries(TEXT_FIELDS.map((name) => [name, used.has(name) ? values[name].trim() : (record?.[name] ?? '')])) as TextValues),
        ...(kind === 'restaurant' ? { menu: formatMenu(menu) } : {}),
        files,
        removedPhotos: [...(pending?.removedPhotos ?? []), ...removed],
        nextPosition: Math.max(-1, ...kept.map((photo) => photo.position)) + 1,
        fish: keptFish.map((item, position) => ({
          id: item.id,
          angler: item.angler,
          species: item.species.trim(),
          length_cm: Number(item.length),
          photo_path: item.photo_path,
          extra_photo_paths: item.extra_photo_paths,
          position,
          keptPhotos: item.photos.map((photo) => photo.path),
          files: item.files,
        })),
        removedFish: removedItems(keptFish, saved?.fish, pending?.removedFish, pending?.fish),
        menuItems: keptMenu.map((row, position) => ({
          id: row.id,
          name: row.name.trim(),
          price: row.price ? Number(row.price) : null,
          rating: itemRating(row, raters),
          angler_ratings: toRatings(row.ratings, raters),
          photo_path: row.photo_path,
          extra_photo_paths: row.extra_photo_paths,
          position,
          keptPhotos: row.photos.map((photo) => photo.path),
          files: row.files,
        })),
        removedMenu: removedItems(keptMenu, saved?.menu_items, pending?.removedMenu, pending?.menuItems),
    };
    save.mutate(input, {
      onSuccess: onDone, // 성공하면 폼이 닫히므로 잠금을 풀지 않습니다.
      onError: (error) => {
        if (!(error instanceof RecordConflictError)) return unlock();
        // 폼을 연 뒤 다른 사람이 고쳤습니다. 덮어쓰거나, 닫고 최신 내용을 다시 봅니다.
        const when = new Date(error.updatedAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        if (window.confirm(`다른 사람이 ${when}에 이 기록을 먼저 고쳤습니다. 내가 쓴 내용으로 덮어쓸까요?\n취소하면 창을 닫고 최신 내용을 보여 드립니다.`)) {
          save.mutate({ ...input, force: true }, { onSuccess: onDone, onError: unlock });
        } else {
          onDone();
        }
      },
    });
  });

  const onDelete = () => {
    if (saved && window.confirm('기록과 사진을 삭제할까요?')) remove.mutate(saved, { onSuccess: onDone });
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      {pending && <p className="text-sm text-muted">아직 올리지 않은 저장 대기 내용을 이어서 고칩니다.</p>}
      {/* 맛집은 종료 날짜를 숨깁니다(사용자 요청). 날짜 칸 하나만 반 너비로 둡니다. */}
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={kind === 'restaurant' ? '날짜' : '시작 날짜'}
          type="date"
          error={errors.visited_on?.message}
          {...register('visited_on', {
            required: kind === 'restaurant' ? '날짜를 입력해 주세요.' : '시작 날짜를 입력해 주세요.',
            onChange: (change: ChangeEvent<HTMLInputElement>) => {
              if (getValues('end_date') < change.target.value) setValue('end_date', change.target.value); // 끝 날짜가 앞서지 않게 함께 옮깁니다.
            },
          })}
        />
        {kind !== 'restaurant' && (
          <Field
            label="종료 날짜"
            type="date"
            error={errors.end_date?.message}
            {...register('end_date', {
              validate: (end) => !end || end >= getValues('visited_on') || '시작 날짜 이후로 입력해 주세요.',
            })}
          />
        )}
      </div>
      {/* 혼자 다녀왔으면 그 사람의 평점 칸만 보이고, 그 평점이 곧 평점입니다(평점 대기 아님). */}
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <legend className="mono-label pb-1">다녀온 사람</legend>
        {VISITORS.map((visitor) => (
          <label key={visitor.label} className="flex min-h-11 items-center gap-2">
            <input type="radio" name="record-visitor" className="size-5 accent-ink" checked={solo === visitor.value} onChange={() => setSolo(visitor.value)} />
            {visitor.label}
          </label>
        ))}
      </fieldset>
      {kind === 'fishing' && (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="record-weather" className="mono-label">날씨</label>
            <select id="record-weather" className="min-h-11 border border-field bg-surface px-3 text-ink" {...register('weather')}>
              <option value="">선택 안 함</option>
              {weatherOptions.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
        </>
      )}
      {kind === 'restaurant' && <MenuFieldset value={menu} raters={raters} showErrors={checkedMenu} onChange={setMenu} />}
      {kind !== 'restaurant' && (
        <>
          {fields.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <Field key={field.name} label={field.label} placeholder={field.placeholder} {...register(field.name)} />
              ))}
            </div>
          )}
          <AnglerRatingFields id="record-rating" raters={raters} value={ratings} onChange={setRatings} />
        </>
      )}
      <TextareaField label="메모" {...register('memo')} />

      {kept.length > 0 && (
        <fieldset>
          <legend className="mono-label pb-1.5">올린 사진 (X를 누르고 저장하면 삭제)</legend>
          <ul className="grid grid-cols-3 gap-2">
            {kept.map((photo, index) => (
              <li key={photo.id}>
                <RemovablePhoto
                  src={photo.url}
                  alt={`올린 사진 ${index + 1}`}
                  removeLabel={`올린 사진 ${index + 1} 삭제`}
                  className="aspect-square w-full"
                  onRemove={() => setRemoved((list) => [...list, photo])}
                />
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      {/* 맛집은 메뉴마다 사진을 올립니다. */}
      {kind !== 'restaurant' && (
        <>
          <Field
            label="사진 추가"
            type="file"
            accept="image/*"
            multiple
            hint={`기록당 ${MAX_PHOTOS}장까지 올릴 수 있습니다. 지금 ${Math.max(0, left - files.length)}장 더 고를 수 있습니다.`}
            error={tooMany ? `사진을 ${files.length - left}장 줄여 주세요.` : undefined}
            onChange={(event) => {
              // 여러 번 나눠 골라도 쌓이게 하고, 입력 칸은 비워 같은 파일도 다시 고를 수 있게 합니다.
              const picked = [...(event.target.files ?? [])];
              setFiles((list) => [...list, ...picked]);
              event.target.value = '';
            }}
          />
          {files.length > 0 && (
            <section aria-label="올릴 사진 미리보기">
              <ul className="grid grid-cols-3 gap-2">
                {files.map((file, index) => (
                  <li key={fileKey(file)}>
                    <RemovablePhoto
                      file={file}
                      alt={`올릴 사진 ${index + 1} 미리보기`}
                      removeLabel={`사진 ${index + 1} 빼기`}
                      className="aspect-square w-full"
                      inputBefore
                      onRemove={() => setFiles((list) => list.filter((_, at) => at !== index))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {kind === 'fishing' && <FishFieldset value={fish} soloAngler={solo} showErrors={checkedFish} onChange={setFish} />}

      <ErrorText error={save.error ?? remove.error} />
      <div className="flex flex-wrap justify-end gap-2">
        {record && (
          <IconButton icon="trash" label="삭제" className="button-accent mr-auto" disabled={remove.isPending} onClick={onDelete} />
        )}
        <IconButton type="submit" icon="check" label={save.isPending ? '저장하는 중' : '저장'} primary disabled={save.isPending} />
      </div>
    </form>
  );
};
