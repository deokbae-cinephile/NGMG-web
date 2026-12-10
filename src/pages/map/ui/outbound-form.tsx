import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSavePlace } from '@/entities/place';
import type { PlaceDraft } from '@/shared/api';
import { ErrorText, Field, IconButton, RemovablePhoto, TextareaField } from '@/shared/ui';
import { useSubmitLock } from '@/shared/lib';

type Values = {
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  memo: string;
};

type Props = { initial?: Partial<PlaceDraft>; onDone: () => void };

/** 위도·경도는 화면에 보이지 않고 '현재 위치' 단추를 눌러 채웁니다. 비었으면 저장할 수 없습니다. */
const coordinate = (max: number) => (value: string) =>
  (value.trim() !== '' && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= max) || '위치가 없습니다. \'현재 위치\'를 눌러 위치를 정해 주세요.';

/**
 * 카카오에 없는 장소를 이름·위치·메모로만 등록합니다. 장소 검색(카카오) 없이
 * 브라우저 위치 권한으로 현재 좌표를 가져오거나 주소를 직접 입력합니다.
 */
export const OutboundForm = ({ initial, onDone }: Props) => {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<Values>({
    defaultValues: {
      name: initial?.name ?? '',
      address: initial?.address ?? '',
      latitude: initial?.latitude?.toString() ?? '',
      longitude: initial?.longitude?.toString() ?? '',
      memo: initial?.memo ?? '',
    },
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const lock = useSubmitLock();
  const save = useSavePlace();

  /** 브라우저 위치 권한으로 지금 있는 곳을 받아 위도·경도를 채웁니다. */
  const locate = () => {
    if (locating) return;
    setLocateError('');
    if (!('geolocation' in navigator)) {
      setLocateError('이 브라우저에서는 현재 위치를 쓸 수 없습니다.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setValue('latitude', String(coords.latitude), { shouldValidate: true });
        setValue('longitude', String(coords.longitude), { shouldValidate: true });
      },
      (failure) => {
        setLocating(false);
        setLocateError(
          failure.code === failure.PERMISSION_DENIED
            ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 이 사이트의 위치 권한을 허용해 주세요.'
            : '현재 위치를 찾지 못했습니다. 잠시 뒤 다시 눌러 주세요.',
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  const onValid = (values: Values) => {
    if (!lock.tryLock()) return;
    save.mutate(
      {
        name: values.name,
        address: values.address,
        memo: values.memo,
        kind: 'outbound',
        id,
        isNew: !initial?.id,
        latitude: Number(values.latitude),
        longitude: Number(values.longitude),
        photo,
      },
      {
        onSuccess: onDone, // 성공하면 창이 닫히므로 잠금을 풀지 않습니다.
        onError: lock.unlock,
      },
    );
  };

  return (
    <form onSubmit={(event) => void handleSubmit(onValid)(event)} noValidate className="flex flex-col gap-5">
      <Field label="이름" error={errors.name?.message} {...register('name', { required: '이름을 입력해 주세요.', maxLength: { value: 100, message: '100자까지 입력할 수 있습니다.' } })} />
      <Field label="주소" hint="주소를 직접 입력하거나 \'현재 위치\'로 위도·경도를 정합니다." {...register('address')} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mono-label pb-1.5">위치</legend>
        <p className="text-sm text-muted">지금 있는 곳을 좌표로 가져옵니다. 권한을 켜면 브라우저에서 위치를 묻습니다.</p>
        <IconButton icon="locate" label={locating ? '위치를 찾는 중' : '현재 위치'} onClick={locate} disabled={locating || save.isPending} />
        {locateError && (
          <p role="alert" className="text-sm text-danger">{locateError}</p>
        )}
      </fieldset>
      {/* 위도·경도는 화면에 보이지 않게 둡니다(사용자 요청). */}
      <input type="hidden" {...register('latitude', { validate: coordinate(90) })} />
      <input type="hidden" {...register('longitude', { validate: coordinate(180) })} />
      {(errors.latitude ?? errors.longitude) && (
        <p role="alert" className="text-sm text-danger">
          {(errors.latitude ?? errors.longitude)?.message}
        </p>
      )}
      <TextareaField label="메모" {...register('memo')} />
      <Field
        label={initial?.photo_path ? '장소 사진 바꾸기' : '장소 사진'}
        type="file"
        accept="image/*"
        hint="대표 사진 한 장을 올립니다. 올리기 전에 자동으로 줄입니다."
        onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
      />
      {photo && <RemovablePhoto file={photo} alt="올릴 장소 사진 미리보기" removeLabel="올릴 장소 사진 빼기" inputBefore onRemove={() => setPhoto(null)} />}
      <ErrorText error={save.error} />
      <div className="flex flex-wrap justify-end gap-2">
        <IconButton type="submit" icon="check" label={save.isPending ? '저장하는 중' : '저장'} primary disabled={save.isPending} />
      </div>
    </form>
  );
};