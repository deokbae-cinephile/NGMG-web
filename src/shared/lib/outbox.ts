/**
 * 오프라인 저장 대기열(IndexedDB). 연결이 없거나 신호가 약할 때 저장한 내용을 사진 파일까지 그대로 보관했다가, 연결되면 올립니다.
 * 기기마다 따로 있고 다른 사람에게는 보이지 않습니다.
 */
export type OutboxItem<T = unknown> = { id: string; kind: string; label: string; payload: T; createdAt: string };

const DB = 'ngmg-outbox';
const STORE = 'items';
/** 대기열이 바뀌면 이 이름의 이벤트를 window에 보냅니다. */
export const OUTBOX_EVENT = 'ngmg:outbox';

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      
      transaction.oncomplete = () => resolve(request.result);
      
      const handleError = (error: DOMException | null, requestError: DOMException | null) => {
        const errorMessage = error?.message || requestError?.message || '알 수 없는 오류가 발생했습니다.';
        reject(new Error(errorMessage));
      };
      
      transaction.onabort = () => handleError(transaction.error, request.error);
      transaction.onerror = (event) => {
        event.preventDefault();
        handleError(transaction.error, request.error);
      };
    });
  } finally {
    db.close();
  }
};

/**
 * 파일은 내용(바이트)으로 풀어 보관합니다. 사파리의 개인정보 보호 브라우징은 IndexedDB에 File을 넣지 못합니다.
 * 이 방식 전에 File 그대로 보관한 항목도 그대로 읽습니다.
 */
type PackedFile = { packedFile: ArrayBuffer; name: string; type: string; lastModified: number };
const isPacked = (value: object): value is PackedFile => 'packedFile' in value;

const pack = async (value: unknown): Promise<unknown> => {
  if (value instanceof File) return { packedFile: await value.arrayBuffer(), name: value.name, type: value.type, lastModified: value.lastModified } satisfies PackedFile;
  if (Array.isArray(value)) return Promise.all(value.map(pack));
  if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await pack(item)] as const)));
  return value;
};

const unpack = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(unpack);
  if (!value || typeof value !== 'object' || value instanceof File) return value;
  if (isPacked(value)) return new File([value.packedFile], value.name, { type: value.type, lastModified: value.lastModified });
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, unpack(item)]));
};

const unpackItem = <T>(item: OutboxItem<T>): OutboxItem<T> => ({ ...item, payload: unpack(item.payload) as T });

const changed = () => window.dispatchEvent(new Event(OUTBOX_EVENT));

/** 같은 id(같은 기록)를 다시 넣으면 마지막 내용으로 바꿉니다. */
export const outboxPut = async <T>(item: OutboxItem<T>) => {
  const packed = { ...item, payload: await pack(item.payload) }; // 트랜잭션은 기다리는 동안 닫히므로 먼저 풉니다.
  await run('readwrite', (store) => store.put(packed));
  changed();
};

export const outboxList = async <T>(kind: string) => {
  if (typeof indexedDB === 'undefined') return [];
  const items = await run<OutboxItem<T>[]>('readonly', (store) => store.getAll() as IDBRequest<OutboxItem<T>[]>);
  return items.filter((item) => item.kind === kind).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(unpackItem);
};

/** 대기 중인 항목 수. 사진 파일까지 읽는 outboxList와 달리 개수만 셉니다(비었는지 자주 확인할 때 씀). */
export const outboxCount = async () => {
  if (typeof indexedDB === 'undefined') return 0;
  return run('readonly', (store) => store.count());
};

/** 그 기록의 대기 항목. 없으면 undefined입니다. */
export const outboxGet = async <T>(id: string) => {
  if (typeof indexedDB === 'undefined') return undefined;
  const item = await run('readonly', (store) => store.get(id) as IDBRequest<OutboxItem<T> | undefined>);
  return item && unpackItem(item);
};

/** 이 내용 그대로 아직 대기 중인지. 목록을 읽은 뒤 지웠거나 다시 저장했으면 false입니다. */
export const outboxHas = async ({ id, createdAt }: Pick<OutboxItem, 'id' | 'createdAt'>) => {
  return (await outboxGet(id))?.createdAt === createdAt;
};

/**
 * 다 올린 항목을 지웁니다. 올리는 사이 같은 기록을 다시 저장해 내용이 바뀌었으면(createdAt이 다름) 남겨 두고 다음에 올립니다.
 * 확인과 지우기를 한 트랜잭션에서 해, 그 사이에 새 내용이 끼어들지 않습니다.
 */
export const outboxRemove = async ({ id, createdAt }: Pick<OutboxItem, 'id' | 'createdAt'>) => {
  await run('readwrite', (store) => {
    const request = store.get(id) as IDBRequest<OutboxItem | undefined>;
    request.onsuccess = () => {
      if (request.result?.createdAt === createdAt) store.delete(id);
    };
    return request;
  });
  changed();
};
