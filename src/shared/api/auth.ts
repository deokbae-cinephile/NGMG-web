/*
 * auth-js 대신 쓰는 작은 로그인 클라이언트. 앱은 비밀번호 로그인과 세션 유지(토큰 갱신)만 씁니다.
 * 저장 키와 세션 모양은 supabase-js와 같아서 이미 로그인한 기기는 그대로 유지됩니다.
 */

export type Session = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  /** 초 단위 만료 시각 */
  expires_at: number;
  user: { id: string; email?: string };
};

type Listener = (event: string, session: Session | null) => void;
type AuthError = { status: number; code?: string; message: string };

/** 갱신 토큰이나 세션을 더는 쓸 수 없다는 오류 코드. 이때만 로그아웃하고, 다른 실패(설정·프록시·일시 오류)는 다시 시도합니다. */
const REVOKED = new Set(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'invalid_grant', 'validation_failed']);

/** 계정에 딸린 서비스 워커 캐시. 앱 화면과 JS·CSS 캐시는 남깁니다. */
const clearPrivateCaches = () => {
  if (typeof caches === 'undefined') return;
  void caches
    .keys()
    .then((names) => Promise.all(names.filter((name) => /^ngmg-(data|photos)-/.test(name)).map((name) => caches.delete(name))))
    .catch(() => undefined);
};

/** 만료 1분 전부터 새 토큰을 받습니다. */
const REFRESH_MARGIN = 60;
const now = () => Math.floor(Date.now() / 1000);

export const createAuth = ({ url, key, storageKey }: { url: string; key: string; storageKey: string }) => {
  let current: Session | null = null;
  let refreshing: Promise<Session | null> | undefined;
  let timer: number | undefined;
  const listeners = new Set<Listener>();

  /** 저장된 세션. 저장소를 쓸 수 없으면 undefined, 저장 키가 없으면 null입니다. */
  const readStored = (): Session | null | undefined => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Session | null;
      return value?.access_token && value.refresh_token ? value : null;
    } catch {
      return undefined;
    }
  };
  const read = () => readStored() ?? null;
  const write = (session: Session | null) => {
    try {
      if (session) localStorage.setItem(storageKey, JSON.stringify(session));
      else localStorage.removeItem(storageKey);
    } catch {
      // 저장소를 못 쓰면 이 탭에서만 로그인이 유지됩니다.
    }
  };

  const schedule = () => {
    window.clearTimeout(timer);
    if (!current) return;
    const wait = Math.max(0, current.expires_at - REFRESH_MARGIN - now()) * 1000;
    timer = window.setTimeout(() => void refresh(), Math.min(wait, 2 ** 31 - 1));
  };

  const retryLater = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void refresh(), 30_000);
  };

  const set = (event: string, session: Session | null, store = true) => {
    // 로그아웃하거나 다른 계정이 되면 앞 계정의 오프라인 캐시(DB 응답·사진, public/sw.js)를 지웁니다.
    if (current && current.user.id !== session?.user.id) clearPrivateCaches();
    current = session;
    if (store) write(session);
    schedule();
    listeners.forEach((listener) => listener(event, session));
  };

  const request = async (path: string, body: object): Promise<{ session?: Session; error?: AuthError }> => {
    const response = await fetch(`${url}/auth/v1${path}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    // 응답 본문의 모양은 오류/성공에 따라 다르므로 필드를 모두 옵션으로 두는 타입으로 단언한다.
    const data = (await response.json().catch(() => ({}))) as {
      error_code?: string;
      error?: string;
      msg?: string;
      error_description?: string;
      message?: string;
      access_token: string;
      refresh_token: string;
      token_type: string;
      expires_in: number;
      /** 서버가 주면 쓰고, 없으면 expires_in으로 계산한다 */
      expires_at?: number;
      user: { id: string; email?: string };
    };
    if (!response.ok) return { error: { status: response.status, code: data.error_code ?? data.error, message: data.msg ?? data.error_description ?? data.message ?? '' } };
    return { session: { ...data, expires_at: data.expires_at ?? now() + data.expires_in } };
  };

  /** 갱신 한 번. 갱신 토큰이 무효면 로그아웃하고, 네트워크 오류면 세션을 두고 나중에 다시 시도합니다. */
  const runRefresh = async (): Promise<Session | null> => {
    try {
      // 다른 탭이 이미 갱신된 세션을 저장했으면 그것을 씁니다.
      const stored = read();
      if (stored && stored.expires_at - REFRESH_MARGIN > now()) {
        set('TOKEN_REFRESHED', stored, false);
        return stored;
      }
      if (!current) return null; // 이미 로그아웃된 상태

      const usedToken = current.refresh_token;
      const { session, error } = await request('/token?grant_type=refresh_token', { refresh_token: usedToken });

      // 요청하는 사이 다른 탭이 로그아웃했거나 세션을 바꿨는지 확인합니다. 저장소를 읽을 수 없으면(undefined) 이 탭의 세션만 봅니다.
      const latest = readStored();
      if (latest === null) {
        set('SIGNED_OUT', null, false);
        return null;
      }
      if (latest && latest.refresh_token !== usedToken) {
        set('TOKEN_REFRESHED', latest, false);
        return latest;
      }
      // 이 탭의 세션이 그 사이 바뀌었으면(다시 로그인 등) 늦게 온 응답을 버립니다.
      if (current?.refresh_token !== usedToken) return current;

      if (session) {
        set('TOKEN_REFRESHED', session);
        return session;
      }
      if (error && REVOKED.has(error.code ?? '')) {
        set('SIGNED_OUT', null);
        return null;
      }
      retryLater(); // 서버·프록시의 일시 오류
      return current;
    } catch {
      retryLater(); // 오프라인
      return current;
    }
  };

  /**
   * 갱신은 한 번에 하나만 보냅니다. 진행 중이면 그 결과를 함께 기다립니다.
   * 끝난 뒤(finally)에 자리를 비웁니다. 함수 안에서 비우면, 요청 없이 바로 끝나는 경로에서는 끝난 약속이 자리에 다시 들어가 이후 갱신이 영영 멈춥니다.
   */
  const refresh = () =>
    (refreshing ??= runRefresh().finally(() => {
      refreshing = undefined;
    }));

  const ready = (async () => {
    current = read();
    if (current && current.expires_at - REFRESH_MARGIN <= now()) await refresh();
    else schedule();
  })();

  if (typeof window !== 'undefined') {
    // 다른 탭에서 로그인하거나 토큰을 바꾸면 따라갑니다.
    window.addEventListener('storage', (event) => {
      if (event.key === storageKey) set(read() ? 'TOKEN_REFRESHED' : 'SIGNED_OUT', read(), false);
    });
    // 잠자기에서 깨어나면 타이머가 늦을 수 있어 바로 확인합니다.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && current && current.expires_at - REFRESH_MARGIN <= now()) void refresh();
    });
  }

  return {
    /** 요청 직전에 부릅니다. 만료가 가까우면 새 토큰을 받은 뒤 돌려줍니다. */
    getSession: async () => {
      await ready;
      if (current && current.expires_at - REFRESH_MARGIN <= now()) await refresh();
      return { data: { session: current } };
    },
    signInWithPassword: async (credentials: { email: string; password: string }) => {
      try {
        const { session, error } = await request('/token?grant_type=password', credentials);
        if (session) set('SIGNED_IN', session);
        return { error: error ?? null };
      } catch {
        return { error: { status: 0, message: 'network' } };
      }
    },
    /**
     * 이 기기에서만 로그아웃합니다(scope=local, 다른 기기의 로그인은 그대로).
     * 화면은 바로 로그아웃하고, 서버의 세션 지우기는 실패해도(오프라인 등) 넘어갑니다. 기기에 토큰이 남지 않아 다시 쓸 수 없습니다.
     */
    signOut: async () => {
      await ready;
      const token = current?.access_token;
      set('SIGNED_OUT', null);
      if (!token) return;
      await fetch(`${url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}` } }).catch(() => undefined);
    },
    /** 지금 세션을 먼저 한 번 알리고, 바뀔 때마다 알립니다. */
    onAuthStateChange: (listener: Listener) => {
      listeners.add(listener);
      void ready.then(() => listeners.has(listener) && listener('INITIAL_SESSION', current));
      return { data: { subscription: { unsubscribe: () => void listeners.delete(listener) } } };
    },
  };
};
