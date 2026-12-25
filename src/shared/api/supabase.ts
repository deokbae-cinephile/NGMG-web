import { PostgrestClient } from '@supabase/postgrest-js';
import { createAuth } from './auth';

const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error('.env에 VITE_SUPABASE_URL과 VITE_SUPABASE_ANON_KEY를 넣어 주세요.');

/*
 * supabase-js 대신 DB 클라이언트(postgrest-js)만 쓰고, 로그인(auth.ts)과 사진 저장소는 직접 요청합니다.
 * 실시간(realtime)·함수(functions)를 빼 첫 화면에 받는 코드를 줄였습니다.
 * supabase-js와 같은 저장 키를 써서 이미 로그인한 기기는 그대로 유지됩니다.
 */
const auth = createAuth({ url, key, storageKey: `sb-${new URL(url).hostname.split('.')[0]}-auth-token` });

/** 서버의 답을 받지 못했습니다(끊김·시간 초과·일시 장애). 내용이 거절된 것이 아니므로 나중에 그대로 다시 보내면 됩니다. */
export class UnreachableError extends Error {}

/** 0은 요청이 나가지 못했거나 시간이 넘은 것, 401은 신호가 약해 로그인 토큰을 새로 받지 못한 것입니다. */
const UNREACHABLE = new Set([0, 401, 408, 429, 502, 503, 504, 520, 521, 522, 523, 524]);
export const isUnreachable = (status: number) => UNREACHABLE.has(status);

/** 신호가 끊기면(시간 초과 등) 약속이 끝나지 않아도 기다리기를 그만둡니다. */
const untilAborted = <T>(promise: Promise<T>, signal?: AbortSignal | null) => {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new UnreachableError('시간이 넘었습니다.'));
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
};

/** 요청마다 로그인 토큰(없으면 공개 키)을 붙입니다. */
const authedFetch: typeof fetch = async (input, init) => {
  // 토큰 갱신은 중간에 끊지 않고 기다리기만 그만둡니다(끊으면 새로 받은 토큰을 잃습니다).
  const { data } = await untilAborted(auth.getSession(), init?.signal);
  const headers = new Headers(init?.headers);
  if (!headers.has('apikey')) headers.set('apikey', key);
  if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${data.session?.access_token ?? key}`);
  return fetch(input, { ...init, headers });
};

const rest = new PostgrestClient(`${url}/rest/v1`, { fetch: authedFetch });

type StorageResult<T> = { data: T | null; error: Error | null };

/** Storage REST 요청. 실패해도 던지지 않고 storage-js처럼 error로 돌려줍니다. */
const storageCall = async <T>(path: string, init: RequestInit): Promise<StorageResult<T>> => {
  try {
    const response = await authedFetch(`${url}/storage/v1${path}`, init);
    // 응답 본문의 모양은 엔드포인트마다 다르므로 unknown으로 받아 필요한 곳에서만 단언한다.
    const body = (await response.json().catch(() => null)) as { message?: string; error?: string } | T | null;
    if (response.ok) return { data: body as T, error: null };
    const errBody = body as { message?: string; error?: string } | null;
    const message = errBody?.message ?? errBody?.error ?? `사진 저장소 요청 실패 (${response.status})`;
    return { data: null, error: isUnreachable(response.status) ? new UnreachableError(message) : new Error(message) };
  } catch (error) {
    return { data: null, error: new UnreachableError(error instanceof Error ? error.message : String(error)) };
  }
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/**
 * storage-js 대신 쓰는 사진 저장소 클라이언트. 앱이 쓰는 서명 주소·올리기·지우기만 Storage REST로 직접 보냅니다.
 * storage-js(와 딸린 iceberg-js)를 빼서 첫 화면에 받는 코드를 줄였습니다. 쓰는 모양은 storage-js와 같습니다.
 */
const bucket = (id: string) => ({
  createSignedUrls: async (paths: string[], expiresIn: number) => {
    const result = await storageCall<{ path: string | null; signedURL: string | null; error: string | null }[]>(`/object/sign/${id}`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ expiresIn, paths }),
    });
    // 서버는 Storage 주소 뒤에 붙일 상대 경로를 줍니다.
    return { ...result, data: result.data?.map((item) => ({ ...item, signedUrl: item.signedURL ? `${url}/storage/v1${item.signedURL}` : null })) ?? null };
  },
  upload: (path: string, file: Blob, { upsert = false, contentType, signal }: { upsert?: boolean; contentType?: string; signal?: AbortSignal } = {}) =>
    storageCall<{ Key: string }>(`/object/${id}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType ?? (file.type || 'application/octet-stream'), 'cache-control': 'max-age=3600', 'x-upsert': String(upsert) },
      body: file,
      signal,
    }),
  remove: (paths: string[], signal?: AbortSignal) => storageCall<unknown[]>(`/object/${id}`, { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ prefixes: paths }), signal }),
});

export const supabase = {
  auth,
  from: (table: string) => rest.from(table),
  rpc: (fn: string, args: Record<string, unknown>) => rest.rpc(fn, args),
  /** 표의 행을 돌려주는 DB 함수(search_records)를 표처럼 읽습니다. from()처럼 select·조건·정렬·페이지를 이어 붙이고, GET이라 오프라인 캐시에도 저장됩니다. */
  fromFunction: (fn: string, args: Record<string, unknown>) => rest.rpc(fn, args, { get: true }),
  /**
   * 읽기만 하는 DB 함수(집계)를 불러 결과를 돌려주고, 실패하면 message로 오류를 던집니다.
   * GET으로 불러, 서비스 워커가 다른 조회처럼 마지막 응답을 오프라인용으로 저장합니다.
   * 결과 타입(T)은 DB 함수의 반환 모양과 맞춰 부르는 쪽이 정합니다. DB 결과의 타입 단언은 여기 한 곳에만 둡니다.
   */
  read: async <T>(fn: string, message: string, args: Record<string, unknown> = {}): Promise<T> => {
    const { data, error } = (await rest.rpc(fn, args, { get: true })) as { data: T; error: unknown };
    if (error) throw new Error(message);
    return data;
  },
  storage: { from: bucket },
  /** Edge Function 호출. 로그인 토큰과 공개 키를 붙입니다. */
  functions: { fetch: (name: string, init?: RequestInit) => authedFetch(`${url}/functions/v1/${name}`, init) },
};
export const PHOTO_BUCKET = 'record-photos';
/** 비공개 사진의 서명 주소 유효 시간(24시간). 탭을 오래 열어 두어도 사진이 깨지지 않고, 탭으로 돌아오면 목록과 함께 새로 받습니다. */
export const SIGNED_URL_SECONDS = 86_400;
