import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuth, type Session } from './auth';

const KEY = 'test-auth';
const nowSeconds = () => Math.floor(Date.now() / 1000);
const sessionOf = (name: string, expiresAt: number): Session => ({
  access_token: `access-${name}`,
  refresh_token: `refresh-${name}`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: expiresAt,
  user: { id: 'user-1' },
});
const store = (session: Session) => localStorage.setItem(KEY, JSON.stringify(session));
const start = () => createAuth({ url: 'http://localhost', key: 'anon', storageKey: KEY });
/** 갱신 요청에 새 세션('new', 1시간)을 돌려주는 가짜 서버 */
const stubServer = () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(sessionOf('new', nowSeconds() + 3600)), { status: 200 })));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('createAuth 토큰 갱신', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('만료가 가까운 세션은 요청 전에 새 토큰으로 바꾼다', async () => {
    const fetchMock = stubServer();
    store(sessionOf('old', nowSeconds() + 30));
    const { data } = await start().getSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.session?.access_token).toBe('access-new');
  });

  it('동시에 여러 번 불러도 갱신 요청은 한 번만 보낸다', async () => {
    const fetchMock = stubServer();
    store(sessionOf('old', nowSeconds() + 30));
    const auth = start();
    await Promise.all([auth.getSession(), auth.getSession(), auth.getSession()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // 고치기 전에는 저장된 세션을 그대로 쓰는 경로를 한 번 지나면 끝난 약속이 남아, 이후 갱신 요청을 영영 보내지 않았습니다.
  it('다른 탭이 갱신한 세션을 한 번 쓴 뒤에도 만료가 가까우면 다시 갱신한다', async () => {
    const fetchMock = stubServer();
    store(sessionOf('old', nowSeconds() + 120)); // 1분 뒤 갱신 타이머
    const auth = start();
    await auth.getSession();

    // 다른 탭이 먼저 갱신해 저장했지만, 이 탭은 멈춰 있어 storage 이벤트를 받지 못한 상황
    store(sessionOf('other-tab', nowSeconds() + 3600));
    await vi.advanceTimersByTimeAsync(61_000);
    expect(fetchMock).toHaveBeenCalledTimes(0); // 저장된 새 세션을 그대로 씀
    expect((await auth.getSession()).data.session?.access_token).toBe('access-other-tab');

    // 그 세션도 만료가 가까워지면 서버에 갱신을 요청해야 합니다.
    await vi.advanceTimersByTimeAsync(3_600_000);
    const { data } = await auth.getSession();
    expect(fetchMock).toHaveBeenCalled();
    expect(data.session?.access_token).toBe('access-new');
  });

  it('갱신 토큰이 무효면 로그아웃하고 저장된 세션을 지운다', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error_code: 'refresh_token_not_found' }), { status: 400 }))));
    store(sessionOf('old', nowSeconds() + 30));
    const { data } = await start().getSession();
    expect(data.session).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('서버의 일시 오류에는 세션을 두고 나중에 다시 시도한다', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}', { status: 500 })));
    vi.stubGlobal('fetch', fetchMock);
    store(sessionOf('old', nowSeconds() + 30));
    const auth = start();
    expect((await auth.getSession()).data.session?.access_token).toBe('access-old');
    const before = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30_000); // 30초 뒤 다시 시도
    expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
  });
});
