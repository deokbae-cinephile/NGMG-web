// 다크 테마 스크린샷을 찍습니다. node e2e/shots-dark.mjs 로 실행합니다.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const PORT = 5199;
const url = `http://localhost:${PORT}/`;
// public/에 두면 운영 사이트에 함께 배포되므로, 커밋하지 않는 test-results/ 아래에 저장합니다.
const SCREENSHOT_DIR = join(process.cwd(), 'test-results', 'shots-dark');

mkdirSync(SCREENSHOT_DIR, { recursive: true });

const server = spawn('node_modules/.bin/vite', ['--port', String(PORT), '--strictPort'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_SUPABASE_URL: `http://localhost:${PORT}/fake-supabase`,
    VITE_SUPABASE_ANON_KEY: 'demo',
    VITE_KAKAO_MAP_KEY: 'demo',
  },
});

for (let tries = 0; ; tries += 1) {
  const up = await fetch(url).then(() => true, () => false);
  if (up) break;
  if (tries > 100) throw new Error('개발 서버가 시작되지 않았습니다.');
  await new Promise((resolve) => setTimeout(resolve, 200));
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const { demoSeed } = await import('./demo-data.ts');
const { startFakeBackend } = await import('./fake-backend.ts');
await startFakeBackend(page, demoSeed(new Date()));

await page.addInitScript(() => {
  localStorage.setItem('ngmg:theme', 'dark');
});

await page.goto(url);
await page.getByRole('heading', { name: '내 장소', exact: true }).waitFor();

const pages = [
  { path: '/', name: 'map' },
  { path: '/schedule', name: 'schedule' },
  { path: '/records', name: 'records' },
];

for (const { path, name } of pages) {
  await page.goto(`${url}${path.replace(/\//, '')}`);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(SCREENSHOT_DIR, `${name}-dark.png`), fullPage: false });
  console.log(`✔ ${name}-dark.png 저장됨`);
}

await page.goto(`${url}guide-stats`);
await page.waitForTimeout(1000);
await page.screenshot({ path: join(SCREENSHOT_DIR, 'guide-stats-dark.png'), fullPage: false });
console.log('✔ guide-stats-dark.png 저장됨');

await browser.close();
server.kill();
console.log(`\n스크린샷이 ${SCREENSHOT_DIR}/ 에 저장되었습니다.`);
