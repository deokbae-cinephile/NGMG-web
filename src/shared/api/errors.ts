import { APP_VERSION } from '@/shared/config';
import { supabase } from './supabase';

/** 한 번 연 동안 남기는 최대 건수. 같은 오류가 되풀이되거나 오류가 쏟아져도 요청과 표가 불어나지 않게 합니다. */
const MAX_PER_VISIT = 5;
const sent = new Set<string>();

/** 어디서 잡았는지: 화면 오류(ErrorBoundary), 전역 오류, 처리하지 않은 약속 실패 */
type Source = 'boundary' | 'window' | 'promise';

/** 이보다 긴 글은 가리는 데 시간이 걸려 화면이 멈출 수 있습니다. 잘라서 쓰면 가릴 부분이 반쯤 남을 수 있어 통째로 뺍니다. */
const MAX_REDACT = 8000;

/** 오류 글에서 개인정보가 될 수 있는 부분을 가립니다: 읽지 못한 응답 본문, 주소의 쿼리(검색어·서명 토큰), 로그인 토큰, 이메일 */
export const redact = (text: string) =>
  text.length > MAX_REDACT
    ? `(${text.length}자라 남기지 않음)`
    : text
        // 본문 속 주소를 먼저 고치면 따옴표 짝이 깨지므로 본문부터 가립니다.
        .replace(/,?\s*(\.\.\.)?"[^]*"(\.\.\.)? is not valid JSON/g, ' (응답 본문 가림) is not valid JSON')
        .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s]*/g, '$1')
        .replace(/\beyJ[\w-]+(\.[\w-]+)*/g, '[토큰]')
        .replace(/[\w.+-]{1,64}@[\w-]+(\.[\w-]+)+/g, '[이메일]');

/** 어느 화면인지: 경로와 쿼리의 이름만 남기고 값(검색어 등)은 뺍니다. */
const currentPage = () => {
  const names = [...new URLSearchParams(location.search).keys()];
  return location.pathname + (names.length ? `?${names.join('&')}` : '');
};

/**
 * 운영에서 난 오류를 DB(client_errors)에 한 줄 남깁니다. 볼 때는 Supabase 대시보드의 표에서 봅니다.
 * 같은 문구는 한 번만, 한 번 연 동안 5건까지만 남깁니다. 로그인 전이거나 남기지 못해도(오프라인 등) 화면에는 영향을 주지 않습니다.
 * 개발 서버에서는 남기지 않습니다.
 */
export const reportError = (error: unknown, source: Source) => {
  if (!import.meta.env.PROD) return;
  const message = redact(error instanceof Error ? error.message : String(error)).slice(0, 500);
  if (!message || sent.has(message) || sent.size >= MAX_PER_VISIT) return;
  sent.add(message);
  const stack = error instanceof Error ? redact(error.stack ?? '').slice(0, 4000) : '';
  void (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return; // 로그인한 계정만 남길 수 있습니다(RLS).
      await supabase.from('client_errors').insert({
        source,
        message,
        stack,
        url: currentPage().slice(0, 300),
        app_version: APP_VERSION,
        user_agent: navigator.userAgent.slice(0, 300),
      });
    } catch {
      // 오류 기록이 또 다른 오류를 만들지 않게 합니다.
    }
  })();
};
