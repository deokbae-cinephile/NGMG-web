import { compressImageWithThumb } from '@/shared/lib';
import { PHOTO_BUCKET, SIGNED_URL_SECONDS, supabase } from './supabase';

/** 서명 주소에서 토큰을 뺀 앞부분 (…/storage/v1/object/sign/버킷) */
const signedPathBase = () => `${import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')}/storage/v1/object/sign/${PHOTO_BUCKET}`;

/** 썸네일은 긴 변 480px. 64px 칸과 도감 카드처럼 작게 보이는 곳에 씁니다. */
const THUMB_SIZE = 480;

/** 'a/b.jpg'의 썸네일은 'a/b.thumb.jpg'에 둡니다. */
const thumbPath = (path: string) => `${path.replace(/\.jpg$/, '')}.thumb.jpg`;

export type PhotoUrls = { url: string; thumb: string };

/** 받아 둔 서명 주소(경로별). 목록을 다시 불러와도 같은 주소를 써서 사진을 다시 받지 않게 합니다. */
const signedCache = new Map<string, PhotoUrls & { expires: number }>();
/** 남은 시간이 이보다 짧으면 새로 받습니다. */
const REUSE_MARGIN = 3_600_000;

// 계정이 바뀌면 받아 둔 주소를 버리고, 바뀌기 전에 시작한 요청의 결과도 기억하지 않습니다.
let account: string | undefined;
let generation = 0;
supabase.auth.onAuthStateChange((_event, session) => {
  const next = session?.user.id;
  if (next === account) return;
  account = next;
  generation += 1;
  signedCache.clear();
});
/** 썸네일 없이 원본으로 대신한 주소를 다시 쓰는 시간 */
const FALLBACK_REUSE = 600_000;

/** 사진을 줄여 올리고 썸네일도 함께 올립니다. limit(ms)을 넘기면 그만둡니다. 썸네일을 못 올려도 원본을 쓰므로 실패로 보지 않습니다. */
export const uploadPhoto = async (path: string, file: File, limit?: number) => {
  const { full, thumb } = await compressImageWithThumb(file, THUMB_SIZE);
  const bucket = supabase.storage.from(PHOTO_BUCKET);
  const signal = limit ? AbortSignal.timeout(limit) : undefined; // 사진을 줄이는 시간은 넣지 않습니다.
  // 원본과 썸네일을 함께 올립니다. 원본이 실패하면 같은 경로로 다시 올리므로 남은 썸네일은 덮어씁니다.
  const [result] = await Promise.all([
    bucket.upload(path, full, { upsert: true, contentType: 'image/jpeg', signal }),
    bucket.upload(thumbPath(path), thumb, { upsert: true, contentType: 'image/jpeg', signal }),
  ]);
  return result;
};

/** 사진과 썸네일을 함께 지웁니다. 없는 파일은 서버가 건너뜁니다. 저장이 끝난 뒤의 정리라 10초까지만 기다립니다. */
export const removePhotos = async (paths: (string | null | undefined)[]) => {
  const list = paths.filter((path): path is string => Boolean(path));
  list.forEach((path) => signedCache.delete(path));
  if (list.length) await supabase.storage.from(PHOTO_BUCKET).remove(list.flatMap((path) => [path, thumbPath(path)]), AbortSignal.timeout(10_000));
};

/**
 * 비공개 버킷이라 서명 주소를 받아 표시합니다. 썸네일이 없는 예전 사진은 썸네일 자리에도 원본 주소를 씁니다.
 * 원본과 썸네일 주소를 한 번의 요청으로 받습니다. throwOnError면 서명 요청이 실패했을 때 오류를 던집니다.
 */
export const signPhotos = async (paths: string[], { throwOnError = false } = {}) => {
  const urls = new Map<string, PhotoUrls>();
  const now = Date.now();
  // 다시 쓸 수 없게 된 주소는 지워, 오래 켜 둔 탭에서 캐시가 계속 커지지 않게 합니다.
  signedCache.forEach((cached, path) => {
    if (cached.expires - now <= REUSE_MARGIN) signedCache.delete(path);
  });
  // 받아 둔 주소가 1시간 넘게 남았으면 그대로 씁니다. 주소가 같아야 브라우저가 사진을 다시 받지 않습니다.
  const unique = [...new Set(paths)].filter((path) => {
    const cached = signedCache.get(path);
    if (cached && cached.expires - now > REUSE_MARGIN) {
      urls.set(path, cached);
      return false;
    }
    return true;
  });
  if (!unique.length) return urls;
  const started = generation;
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls([...unique, ...unique.map(thumbPath)], SIGNED_URL_SECONDS);
  // 오프라인이면 토큰 없는 서명 경로를 씁니다. 서비스 워커(public/sw.js)가 사진을 토큰을 뺀 경로로 저장해 두어 이미 본 사진은 그대로 보입니다.
  if (error && !navigator.onLine) {
    const base = signedPathBase();
    unique.forEach((path) => urls.set(path, { url: `${base}/${path}`, thumb: `${base}/${thumbPath(path)}` }));
    return urls;
  }
  // 목록은 사진 없이도 보이므로 그대로 두고, 사진 주소만 따로 받는 곳(도감)은 실패를 알려 다시 받게 합니다.
  if (error && throwOnError) throw error;
  const signed = new Map(data?.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])));
  unique.forEach((path) => {
    const url = signed.get(path);
    if (!url) return;
    const thumb = signed.get(thumbPath(path));
    const photo = { url, thumb: thumb ?? url };
    urls.set(path, photo);
    if (started !== generation) return; // 그 사이 계정이 바뀌었습니다.
    // 썸네일이 없어 원본으로 대신한 결과는 10분만 기억합니다. 그 사이 썸네일이 생기면 곧 썸네일로 바뀝니다.
    signedCache.set(path, { ...photo, expires: thumb ? now + SIGNED_URL_SECONDS * 1000 : now + REUSE_MARGIN + FALLBACK_REUSE });
  });
  return urls;
};
