import { useRef } from 'react';
import type { MenuItem } from '@/entities/record';
import { Field, IconButton, TextareaField } from '@/shared/ui';
import { ItemPhotosField, type SavedPhoto } from './item-photos-field';
import { AnglerRatingFields, toDraft, toRatings, type RatingDraft } from './angler-rating-fields';

export type MenuRow = {
  id: string;
  name: string;
  price: string;
  ratings: RatingDraft;
  /** 조사별 평점이 생기기 전에 남긴 평점. 조사별 평점을 주면 그쪽을 씁니다. */
  legacyRating: number | null;
  /** 폼을 열 때의 사진(빠진 사진을 지우는 데 씀) */
  photo_path: string | null;
  extra_photo_paths: string[];
  /** 남길 사진과 새로 올릴 사진(합쳐 5장까지) */
  photos: SavedPhoto[];
  files: File[];
};

export const newMenuRow = (item?: MenuItem): MenuRow => ({
  id: item?.id ?? crypto.randomUUID(),
  name: item?.name ?? '',
  price: item?.price?.toString() ?? '',
  ratings: toDraft(item?.angler_ratings),
  legacyRating: item && !Object.keys(item.angler_ratings ?? {}).length ? item.rating : null,
  photo_path: item?.photo_path ?? null,
  extra_photo_paths: item?.extra_photo_paths ?? [],
  photos: item
    ? [
        ...(item.photo_path ? [{ path: item.photo_path, url: item.photo_thumb_url ?? item.photo_url }] : []),
        ...(item.extra_photos ?? []).map((photo) => ({ path: photo.path, url: photo.thumb ?? photo.url })),
      ]
    : [],
  files: [],
});

/** 이름 없이 가격·평점·사진만 적은 줄. 평점은 평점을 주는 사람(raters)의 것만 봅니다(다녀온 사람을 바꿔 숨은 칸의 값은 저장하지 않음). */
const nameError = (row: MenuRow, raters?: readonly string[]) =>
  (row.price || Object.keys(toRatings(row.ratings, raters)).length || row.files.length) && !row.name.trim() ? '음식 이름을 입력해 주세요.' : undefined;
// 비었거나 0~9로만 된 십진수만 받습니다(Number()는 '0x10'·'1e3'도 숫자로 바꾸므로 쓰지 않음).
const priceError = (row: MenuRow) => (row.price !== '' && !/^\d+$/.test(row.price) ? '0 이상의 정수로 입력해 주세요.' : undefined);

/** 내용을 적다 만 줄 */
export const menuRowError = (row: MenuRow, raters?: readonly string[]) => nameError(row, raters) ?? priceError(row);

/** raters: 음식 평점을 주는 사람. 혼자 다녀온 기록은 그 사람의 평점 칸만 보입니다. */
type Props = { value: MenuRow[]; raters: readonly string[]; showErrors: boolean; onChange: (rows: MenuRow[]) => void };

/** 메뉴 이름 칸을 글 길이만큼 늘립니다. 긴 이름도 잘리지 않고 여러 줄로 다 보입니다. */
const fitHeight = (input: HTMLTextAreaElement) => {
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight + 2}px`; // 위아래 테두리 1px씩
};

/** 맛집 기록의 음식(화면 표기는 '음식', 코드와 DB는 menu). 음식마다 가격, 평점, 사진(5장까지)을 적고, 버튼으로 줄을 늘립니다. */
export const MenuFieldset = ({ value, raters, showErrors, onChange }: Props) => {
  const add = useRef<HTMLButtonElement>(null);
  const focusId = useRef<string>(undefined);
  const set = (id: string, patch: Partial<MenuRow>) => onChange(value.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">음식</legend>
      <ul className="flex flex-col gap-3">
        {value.map((row, index) => {
          const label = `음식 ${index + 1}`;
          return (
            <li key={row.id} className="flex flex-col gap-3 border border-soft p-3">
              {/* 이름은 한 줄을 다 쓰고, 길면 칸이 아래로 늘어납니다. 줄바꿈은 넣지 않습니다. */}
              <TextareaField
                ref={(input) => {
                  if (!input) return;
                  fitHeight(input);
                  if (focusId.current === row.id) {
                    focusId.current = undefined;
                    input.focus();
                  }
                }}
                label={label}
                rows={1}
                className="menu-name min-h-11 w-full resize-none rounded-none border border-field bg-surface px-3 py-2 text-ink placeholder:text-muted aria-invalid:border-danger"
                placeholder="예: 모둠회 중"
                maxLength={60}
                value={row.name}
                error={showErrors ? nameError(row, raters) : undefined}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
                onChange={(event) => {
                  fitHeight(event.target);
                  set(row.id, { name: event.target.value.replace(/\s*\n\s*/g, ' ') });
                }}
              />
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={`${label} 가격 (원)`}
                  // 숫자 칸(type=number)은 초점이 있을 때 마우스 휠로 값이 바뀌므로 글자 칸에 숫자 키패드만 띄웁니다.
                  // 쉼표·공백·'원'만 지우고, 소수점·음수 같은 잘못된 값은 바꾸지 않고 저장할 때 오류로 알립니다.
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={row.price}
                  error={showErrors ? priceError(row) : undefined}
                  onChange={(event) => set(row.id, { price: event.target.value.replace(/[,\s원]/g, '') })}
                />
              </div>
              <AnglerRatingFields id={`${row.id}-rating`} prefix={`${label} `} raters={raters} value={row.ratings} onChange={(ratings) => set(row.id, { ratings })} />
              <ItemPhotosField id={`${row.id}-photo`} label={label} photos={row.photos} files={row.files} onChange={(next) => set(row.id, next)} />
              {value.length > 1 && (
                <div className="flex justify-end">
                  <IconButton
                    icon="trash"
                    label={`${label} 빼기`}
                    onClick={() => {
                      onChange(value.filter((item) => item.id !== row.id));
                      add.current?.focus();
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <IconButton
        ref={add}
        icon="plus"
        label="음식 추가"
        className="self-start"
        onClick={() => {
          const row = newMenuRow();
          focusId.current = row.id;
          onChange([...value, row]);
        }}
      />
    </fieldset>
  );
};
