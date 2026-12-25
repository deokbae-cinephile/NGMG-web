import { afterEach, expect, it, vi } from 'vitest';
import { enablePush } from './push';

const { upsert, fetchFunction } = vi.hoisted(() => ({ upsert: vi.fn(), fetchFunction: vi.fn() }));
vi.mock('@/shared/api', () => ({ supabase: { from: () => ({ upsert }), functions: { fetch: fetchFunction } } }));

afterEach(() => vi.unstubAllGlobals());

/** 브라우저에 남은 구독(만들 때 쓴 서버 키의 바이트)이 있는 기기에서 알림을 켭니다. 서버의 공개 키 'AQID'는 바이트 1, 2, 3입니다. */
const enableWith = async (key: number[]) => {
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const subscriptionOf = (endpoint: string) => ({ options: { applicationServerKey: new Uint8Array(key).buffer }, unsubscribe, toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }) });
  const pushManager = { getSubscription: vi.fn().mockResolvedValue(subscriptionOf('old')), subscribe: vi.fn().mockResolvedValue(subscriptionOf('new')) };
  const registration = { pushManager };
  vi.stubGlobal('Notification', { requestPermission: vi.fn().mockResolvedValue('granted') });
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: vi.fn().mockResolvedValue(registration), ready: Promise.resolve(registration) } });
  upsert.mockResolvedValue({ error: null });
  fetchFunction.mockImplementation((_name: string, init?: RequestInit) => Promise.resolve(Response.json(init ? { sent: 1 } : { publicKey: 'AQID' })));
  await expect(enablePush()).resolves.toEqual({ tested: true });
  return unsubscribe;
};

it('같은 서버 키로 만든 구독은 그대로 쓴다', async () => {
  expect(await enableWith([1, 2, 3])).not.toHaveBeenCalled();
  expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ endpoint: 'old' }));
});

it('서버 키가 바뀌었으면 옛 구독을 버리고 새로 만든다', async () => {
  expect(await enableWith([9, 9, 9])).toHaveBeenCalled();
  expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ endpoint: 'new' }));
});
