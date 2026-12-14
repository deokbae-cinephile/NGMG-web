import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/styles.css';
import { App } from './app/app';
import { reportError } from './shared/api';
import { listenInstallPrompt } from './shared/lib';

listenInstallPrompt();

// 화면 밖에서 난 오류(이벤트 처리, 기다리지 않은 약속 실패)도 운영에서는 DB에 남깁니다. 화면 오류는 ErrorBoundary가 남깁니다.
window.addEventListener('error', (event) => reportError(event.error ?? event.message, 'window'));
window.addEventListener('unhandledrejection', (event) => reportError(event.reason, 'promise'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 아이폰 사파리는 viewport의 user-scalable=no를 무시해, 두 손가락 확대 제스처를 직접 막습니다(사용자 요청).
// 지도는 터치 이벤트로 확대·축소하므로 영향이 없습니다.
document.addEventListener('gesturestart', (event) => event.preventDefault(), { passive: false });

// 오프라인 캐시(public/sw.js). 개발 서버에서는 쓰지 않습니다.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
  // 서비스 워커가 이 페이지를 맡게 되면(처음 설치), 그전에 받은 앱 화면과 화면·폼 코드 목록을 보내 저장하게 합니다.
  // 맡는 순간 받는 중이던 파일은 끝나는 대로 보내고, 연결이 끊겼다 돌아오면 목록을 다시 보냅니다(서비스 워커는 이미 있는 것은 건너뜀).
  const isAsset = (name: string) => name.startsWith(`${location.origin}/assets/`);
  const sendAssets = (urls: string[]) => {
    if (urls.length) navigator.serviceWorker.controller?.postMessage({ type: 'cache-assets', urls });
  };
  const sendAllAssets = () => sendAssets(performance.getEntriesByType('resource').map((entry) => entry.name).filter(isAsset));
  // 새 서비스 워커로 바뀔 때마다(새 배포) 이벤트가 다시 오므로, 새로 받는 파일을 지켜보는 옵저버는 한 번만 만듭니다.
  let watching = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    sendAllAssets();
    if (watching) return;
    watching = true;
    new PerformanceObserver((list) => sendAssets(list.getEntries().map((entry) => entry.name).filter(isAsset))).observe({ type: 'resource' });
  });
  window.addEventListener('online', sendAllAssets);
}
