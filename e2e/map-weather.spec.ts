// E2E: 지도 날씨(장소별 기온 표시, 날씨 서버 응답 처리)
import { expect, test } from '@playwright/test';
import { acceptDialogs, expectAccessible, fakeBackend, place, seed } from './support';

acceptDialogs();

test('지도: 오른쪽 위 날씨 상자는 고른 핀의 날씨 아이콘과 기온만 보여 주고, 고르기 전에는 날씨 아이콘만 둔다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  const badge = page.locator('.weather-badge');
  // 고르기 전: 날씨 상징 아이콘만 있고 기온은 없습니다.
  await expect(badge).toBeVisible();
  await expect(badge.locator('svg')).toHaveCount(1);
  await expect(badge).not.toContainText('°');
  // 높이는 지도 단추와 같은 44px, 좌우 여백은 0.5rem이고 너비는 내용만큼입니다.
  const box = await badge.boundingBox();
  expect(Math.round(box!.height)).toBe(44);
  const pad = (node: Element) => `${getComputedStyle(node).paddingLeft} ${getComputedStyle(node).paddingRight}`;
  expect(await badge.evaluate(pad)).toBe('8px 8px');
  expect(box!.width).toBeLessThan(box!.height * 2); // 예전처럼 넓게 고정하지 않습니다.
  await page.getByRole('button', { name: /^거문도 방파제 \(낚시\) 선택/ }).click();
  await expect(badge).toContainText('14°');
  await expect(badge.locator('[aria-hidden="true"]').filter({ hasText: '구름' })).toHaveCount(0); // 날씨 이름은 화면에 쓰지 않습니다.
  await expect(badge).toContainText('거문도 방파제 지금 날씨 구름, 기온 14도'); // 화면 읽기 프로그램용 문장
  await expectAccessible(page);
  // 무악재역도 같은 방식입니다.
  await page.getByRole('button', { name: '무악재역', exact: true }).click();
  await expect(badge).toContainText('무악재역 지금 날씨');
});

test('지도 날씨: 고른 뒤 받기에 실패하면 그 장소의 날씨를 못 불러왔다고 알린다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ status: 500, body: '' }));
  await page.goto('./');
  // 날씨 안내는 상태 영역(role=status)이라 바뀌면 화면 읽기 프로그램이 알립니다.
  const badge = page.getByRole('status').filter({ hasText: '날씨' });
  await expect(badge).toContainText('장소를 고르면 그곳의 지금 날씨를 보여 줍니다.');
  await page.getByRole('button', { name: /^거문도 방파제 \(낚시\) 선택/ }).click();
  await expect(badge).toContainText('거문도 방파제의 날씨를 불러오지 못했습니다.', { timeout: 10000 });
  await expect(badge).not.toContainText('°');
});

test('지도 날씨: 날씨 서버가 답하지 않으면 오래 기다리지 않고 끊어 다시 받고, 다시 받은 날씨를 보여 준다', async ({ page }) => {
  test.setTimeout(45_000);
  await fakeBackend(page, seed());
  let calls = 0;
  await page.route('https://api.open-meteo.com/**', async (route) => {
    calls += 1;
    if (calls <= 2) return; // 처음 두 요청(모든 핀 미리 받기, 고른 장소)은 답하지 않고 멈춥니다(2026-11-13 장애와 같음).
    await route.fallback(); // 그다음부터는 가짜 날씨 서버가 답합니다.
  });
  await page.goto('./');
  await expect.poll(() => calls).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: /^거문도 방파제 \(낚시\) 선택/ }).click();
  const badge = page.getByRole('status').filter({ hasText: '날씨' });
  await expect(badge).toContainText('거문도 방파제의 날씨를 불러오는 중입니다.');
  await expect(badge).toContainText('14°', { timeout: 25_000 }); // 멈춘 요청을 끊고 다시 받습니다.
  expect(calls).toBeGreaterThanOrEqual(3);
});

test('지도 날씨: 날씨 서버가 계속 답하지 않으면 그 장소의 날씨를 못 불러왔다고 알린다', async ({ page }) => {
  test.setTimeout(45_000);
  await fakeBackend(page, seed());
  await page.route('https://api.open-meteo.com/**', () => undefined); // 늘 멈춥니다.
  await page.goto('./');
  await page.getByRole('button', { name: /^거문도 방파제 \(낚시\) 선택/ }).click();
  const badge = page.getByRole('status').filter({ hasText: '날씨' });
  await expect(badge).toContainText('거문도 방파제의 날씨를 불러오지 못했습니다.', { timeout: 30_000 });
});

test('지도 날씨: 모든 핀의 날씨를 한 번에 미리 받아, 핀마다 그곳 기온을 바로 보여 준다', async ({ page }) => {
  const base = seed();
  await fakeBackend(page, { ...base, places: [...base.places!, { ...place('p8', '북쪽 포인트'), latitude: 36.03 }] });
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith('https://api.open-meteo.com/')) requests.push(request.url());
  });
  await page.goto('./');
  await expect.poll(() => requests.length).toBe(1); // 한 번의 요청에 모든 핀(무악재역 포함)의 좌표를 담습니다.
  expect(new URL(requests[0]!).searchParams.get('latitude')!.split(',').length).toBeGreaterThanOrEqual(3);
  const badge = page.getByRole('status').filter({ hasText: '날씨' });
  await page.getByRole('button', { name: /^거문도 방파제 \(낚시\) 선택/ }).click();
  await expect(badge).toContainText('14°');
  await page.getByRole('button', { name: /^북쪽 포인트 \(낚시\) 선택/ }).click();
  await expect(badge).toContainText('18°'); // 장소마다 그곳의 기온(위도가 다르면 다름)
  await page.getByRole('button', { name: '무악재역', exact: true }).click();
  await expect(badge).toContainText('21°');
  expect(requests).toHaveLength(1); // 핀을 눌러도 다시 받지 않습니다(미리 받은 값).
});