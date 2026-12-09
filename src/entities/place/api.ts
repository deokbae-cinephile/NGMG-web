import { photoFileKey } from '@/shared/lib';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { removePhotos, signPhotos, supabase, uploadPhoto, type Place, type PlaceDraft } from '@/shared/api';
import { SAVE_KEY } from '@/shared/ui';

const withPhotoUrls = async (places: Place[]) => {
  const urls = await signPhotos(places.flatMap((place) => place.photo_path ?? []));
  return places.map((place) => {
    const photo = place.photo_path ? urls.get(place.photo_path) : undefined;
    return photo ? { ...place, photo_url: photo.url, photo_thumb_url: photo.thumb } : place;
  });
};

const fetchPlaces = async () => {
  const { data, error } = await supabase.from('places').select('*').order('name');
  if (error) throw new Error('장소를 불러오지 못했습니다.');
  return withPhotoUrls(data as Place[]);
};

export const usePlaces = () => useQuery({ queryKey: ['places'], queryFn: fetchPlaces });

/**
 * 장소가 바뀌면 다시 읽을 목록: 장소, 장소를 함께 받는 일정, 장소에 딸린 기록(평점·도감 등).
 * 사진 서명 주소·날씨·물품·로그인 정보는 그대로 둡니다.
 */
const PLACE_DEPENDENT_KEYS = [['places'], ['events'], ['records']] as const;

const invalidatePlaceData = (client: QueryClient) =>
  Promise.all(PLACE_DEPENDENT_KEYS.map((queryKey) => client.invalidateQueries({ queryKey })));

type SaveInput = PlaceDraft & { photo?: File | null; removePhoto?: boolean; isNew?: boolean };

/**
 * 저장된 장소를 돌려줍니다. 새 장소는 폼을 열 때 정한 id와 isNew로 넣어, 일부만 저장된 뒤 다시 눌러도 장소가 둘이 되지 않습니다.
 * id 없이 부르면 여기서 id를 정합니다.
 */
export const savePlace = async ({ id, isNew, photo, removePhoto, ...values }: SaveInput) => {
  const previous = values.photo_path ?? null;
  const query = id && !isNew ? supabase.from('places').update(values).eq('id', id) : supabase.from('places').upsert({ ...values, id: id ?? crypto.randomUUID() });
  const { data, error } = (await query.select().single()) as { data: Place | null; error: Error | null };
  if (error) throw new Error('장소를 저장하지 못했습니다.');
  let saved = data as Place;

  if (photo || removePhoto) {
    let path: string | null = null;
    if (photo) {
      path = `places/${saved.id}/${photoFileKey(photo)}.jpg`; // 크기·시각이 같은 사진으로 바꿔도 예전 파일을 덮어쓰지 않습니다.
      const upload = await uploadPhoto(path, photo);
      if (upload.error) throw new Error('장소 사진을 올리지 못했습니다.');
    }
    const update = await supabase.from('places').update({ photo_path: path }).eq('id', saved.id).select().single();
    if (update.error) throw new Error('장소 사진을 저장하지 못했습니다.');
    saved = update.data as Place;
    if (previous && previous !== path) await removePhotos([previous]);
  }
  return saved;
};

export const useSavePlace = () => {
  const client = useQueryClient();
  return useMutation({
    mutationKey: SAVE_KEY,
    mutationFn: savePlace,
    onSuccess: () => invalidatePlaceData(client),
  });
};

const deletePlace = async (place: Pick<Place, 'id' | 'photo_path'>) => {
  // 기록은 DB에서 함께 지워지지만 사진 파일은 직접 지워야 합니다.
  const { data: photos, error: photoError } = await supabase
    .from('record_photos')
    .select('storage_path, records!inner(place_id)')
    .eq('records.place_id', place.id);
  const { data: fish, error: fishError } = await supabase
    .from('fish_catches')
    .select('photo_path, extra_photo_paths, records!inner(place_id)')
    .eq('records.place_id', place.id);
  const { data: menu, error: menuError } = await supabase
    .from('menu_items')
    .select('photo_path, extra_photo_paths, records!inner(place_id)')
    .eq('records.place_id', place.id);
  if (photoError || fishError || menuError) throw new Error('장소를 삭제하지 못했습니다.');
  const { error } = await supabase.from('places').delete().eq('id', place.id);
  if (error) throw new Error('장소를 삭제하지 못했습니다.');
  // 장소를 지운 뒤에 파일을 지웁니다. 삭제에 실패했을 때 남은 기록의 사진이 깨지지 않습니다.
  const paths = [
    ...photos.map((photo) => photo.storage_path as string),
    ...fish.flatMap((item) => [(item.photo_path as string | null) ?? [], (item.extra_photo_paths as string[] | null) ?? []].flat()),
    ...menu.flatMap((item) => [(item.photo_path as string | null) ?? [], (item.extra_photo_paths as string[] | null) ?? []].flat()),
    ...(place.photo_path ? [place.photo_path] : []),
  ];
  await removePhotos(paths);
};

export const useDeletePlace = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deletePlace,
    // 다시 받기를 기다리지 않습니다. 기다리면 지운 장소의 상세 화면이 지도로 옮기기 전에 잠깐 '장소를 찾을 수 없습니다'로 바뀝니다.
    onSuccess: () => {
      void invalidatePlaceData(client);
    },
  });
};
