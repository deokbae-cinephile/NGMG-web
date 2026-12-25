/**
 * 오프라인 저장 대기열(IndexedDB). 연결이 없을 때 저장한 내용을 사진 파일까지 그대로 보관했다가, 연결되면 올립니다.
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

const changed = () => window.dispatchEvent(new Event(OUTBOX_EVENT));

/** 같은 id(같은 기록)를 다시 넣으면 마지막 내용으로 바꿉니다. */
export const outboxPut = async <T>(item: OutboxItem<T>) => {
  await run('readwrite', (store) => store.put(item));
  changed();
};

export const outboxList = async <T>(kind: string) => {
  if (typeof indexedDB === 'undefined') return [];
  const items = await run<OutboxItem<T>[]>('readonly', (store) => store.getAll() as IDBRequest<OutboxItem<T>[]>);
  return items.filter((item) => item.kind === kind).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

/** 대기 중인 항목 수. 사진 파일까지 읽는 outboxList와 달리 개수만 셉니다(비었는지 자주 확인할 때 씀). */
export const outboxCount = async () => {
  if (typeof indexedDB === 'undefined') return 0;
  return run('readonly', (store) => store.count());
};

/** 이 내용 그대로 아직 대기 중인지. 목록을 읽은 뒤 지웠거나 다시 저장했으면 false입니다. */
export const outboxHas = async ({ id, createdAt }: Pick<OutboxItem, 'id' | 'createdAt'>) => {
  const item = await run('readonly', (store) => store.get(id) as IDBRequest<OutboxItem | undefined>);
  return item?.createdAt === createdAt;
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
