// E2E: 지도 단추(위치 지정·현재 위치·여닫기 등 지도 도구)
import { expect, test, type Route } from '@playwright/test';
import { acceptDialogs, expectAccessible, fakeBackend, seed } from './support';

acceptDialogs();

test('지도 단추: 왼쪽 위에 여닫기·위치 지정·무악재역·현재 위치가 위에서 아래로 틈 없이 붙고, 오른쪽 아래에는 지도 확대만 있다. 목록 위는 장소 추가(왼쪽 끝)·목록 확대(오른쪽 끝)다. 무악재역은 길찾기 출발지다', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', '사파리는 단추를 클릭해도 초점을 주지 않아(키보드로 누를 때만) 클릭 뒤 초점 검사가 맞지 않습니다. 크로미움 프로젝트가 검사합니다.');
  await fakeBackend(page, seed());
  await page.goto('./');
  const tools = page.getByRole('group', { name: '지도 단추' });
  const base = tools.getByRole('button', { name: '무악재역', exact: true });
  await expect(base).toHaveAttribute('aria-pressed', 'false');
  const column = await Promise.all(
    [tools.getByRole('button', { name: '지도 단추 접기' }), tools.getByRole('button', { name: '위치 지정', exact: true }), base, tools.getByRole('button', { name: '현재 위치로 이동' })].map((button) => button.boundingBox()),
  );
  const map = (await page.getByRole('region', { name: '장소 지도' }).boundingBox())!;
  expect([Math.round(column[0]!.x - map.x), Math.round(column[0]!.y - map.y)]).toEqual([20, 20]); // 왼쪽 위
  for (let i = 1; i < column.length; i += 1) {
    expect(Math.round(column[i]!.x)).toBe(Math.round(column[0]!.x)); // 같은 세로줄
    expect(Math.round(column[i]!.y)).toBe(Math.round(column[i - 1]!.y + column[i - 1]!.height) - 1); // 틈 없이(선 1px 겹침) 아래로
  }
  const expand = (await page.getByRole('button', { name: '지도 확대' }).boundingBox())!;
  expect([Math.round(map.x + map.width - expand.x - expand.width), Math.round(map.y + map.height - expand.y - expand.height)]).toEqual([20, 20]); // 오른쪽 아래
  // 키보드 이동 순서도 화면 위아래 순서와 같습니다.
  await tools.getByRole('button', { name: '지도 단추 접기' }).focus();
  for (const name of ['위치 지정', '무악재역', '현재 위치로 이동']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name, exact: true }).first()).toBeFocused();
  }
  // 목록 위: 장소 추가는 왼쪽 끝, 목록 확대는 오른쪽 끝
  const region = page.getByRole('region', { name: '내 장소' });
  const head = (await region.locator('.map-actions').boundingBox())!;
  const add = (await region.getByRole('button', { name: '장소 추가' }).boundingBox())!;
  const list = (await region.getByRole('button', { name: '목록 확대' }).boundingBox())!;
  expect(Math.round(add.x)).toBe(Math.round(head.x));
  expect(Math.round(list.x + list.width)).toBe(Math.round(head.x + head.width));
  // 위치 지정은 다시 누르면 취소합니다(켜짐은 aria-pressed).
  const pick = tools.getByRole('button', { name: '위치 지정', exact: true });
  await expect(pick).toHaveText('');
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'false');
  await base.click();
  await expect(base).toHaveAttribute('aria-pressed', 'true');
  const popup = page.getByRole('group', { name: '무악재역 정보' });
  await expect(popup.getByText('길찾기 출발지')).toHaveCount(0);
  await expect(popup.getByRole('link', { name: '자세히 보기' })).toHaveCount(0);
  await expectAccessible(page);
  await base.click();
  await expect(popup).toBeHidden();

  await page.goto('./place?id=p2');
  await expect(page.getByRole('link', { name: '길찾기 (새 창)' })).toHaveAttribute('href', /link\/by\/car\/%EB%AC%B4%EC%95%85%EC%9E%AC%EC%97%AD,37\.5825632,126\.950231\//);
});

test('지도: 현재 위치 단추로 내 위치를 표시하고, 권한이 없으면 안내한다', async ({ page, context }) => {
  await fakeBackend(page, seed());
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 37.5, longitude: 127 });
  await page.goto('./');
  await page.getByRole('button', { name: '현재 위치로 이동' }).click();
  await expect(page.getByRole('img', { name: '내 위치' })).toBeAttached();
  await expect(page.getByRole('status').filter({ hasText: '지도를 현재 위치로 옮겼습니다.' })).toBeAttached();
  // 다른 장소처럼 현재 위치의 날씨를 오른쪽 위에 보여 줍니다.
  const weatherBox = page.getByRole('status').filter({ hasText: /날씨/ });
  await expect(weatherBox).toContainText('°');
  await expect(weatherBox).toContainText(/현재 위치 지금 날씨 .+, 기온 -?\d/);
  await expectAccessible(page);

  // 권한을 거두면 이유와 해결 방법을 알립니다.
  await context.clearPermissions();
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (_ok, fail) => fail?.({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: '' } as GeolocationPositionError);
  });
  await page.getByRole('button', { name: '현재 위치로 이동' }).click();
  await expect(page.getByRole('alert')).toContainText('위치 권한이 꺼져 있습니다');
  await page.waitForTimeout(5500);
  await expect(page.getByRole('alert')).toBeVisible(); // 저절로 사라지지 않습니다.
  // 안내는 오른쪽 아래 지도 확대 단추와 겹치지 않습니다(닫기 단추가 가리지 않게).
  const alertBox = (await page.getByRole('alert').boundingBox())!;
  const cornerBox = (await page.getByRole('button', { name: '지도 확대' }).boundingBox())!;
  expect(alertBox.x + alertBox.width).toBeLessThanOrEqual(cornerBox.x);
  await page.getByRole('button', { name: '위치 안내 닫기' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '현재 위치로 이동' })).toBeFocused(); // 닫은 뒤 초점이 길을 잃지 않습니다.
});

test('지도를 불러오지 못하면 다시 불러오기 단추로 화면을 떠나지 않고 다시 시도한다', async ({ page }) => {
  await fakeBackend(page, seed());
  const fail = (route: Route) => route.abort();
  await page.route('https://dapi.kakao.com/**', fail);
  await page.goto('./');
  await expect(page.getByRole('alert').filter({ hasText: '지도를 불러오지 못했습니다' })).toBeVisible();
  await page.unroute('https://dapi.kakao.com/**', fail); // 연결이 돌아옴
  await page.getByRole('button', { name: '지도 다시 불러오기' }).click();
  await expect(page.getByRole('region', { name: '장소 지도' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: '지도를 불러오지 못했습니다' })).toHaveCount(0);
});

test('지도를 불러오지 못해도 지도 단추(지도 작게 등)는 남아 확대를 닫을 수 있다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.route('https://dapi.kakao.com/**', (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('alert').filter({ hasText: '지도를 불러오지 못했습니다' })).toBeVisible();
  await expect(page.getByRole('group', { name: '지도 단추' })).toBeVisible();
  await page.getByRole('button', { name: '지도 확대' }).click();
  await expect(page.getByRole('button', { name: '지도 작게' })).toBeVisible();
  await page.getByRole('button', { name: '지도 작게' }).click();
  await expect(page.getByRole('button', { name: '지도 확대' })).toBeVisible();
});

test('지도 단추: 왼쪽 위 여닫기 단추로 아래쪽 단추들을 접고 펼치며(상태 기억), 지도를 키워도 된다. 지도 확대는 늘 보인다. 지도 위 안내·단추는 가장자리에서 20px', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.getByRole('group', { name: /핀 색상/ })).toHaveCount(0); // 평점 안내는 없앴습니다.
  const tools = page.getByRole('group', { name: '지도 단추' });
  const toggle = tools.getByRole('button', { name: '지도 단추 접기' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  // 가장자리 간격: 지도 단추(왼쪽 위), 날씨(오른쪽 위), 지도 확대(오른쪽 아래)
  const map = (await page.getByRole('region', { name: '장소 지도' }).boundingBox())!;
  const weather = (await page.getByRole('status').filter({ hasText: /날씨/ }).boundingBox())!;
  const group = (await tools.boundingBox())!;
  expect([Math.round(group.x - map.x), Math.round(group.y - map.y)]).toEqual([20, 20]);
  expect([Math.round(map.x + map.width - weather.x - weather.width), Math.round(weather.y - map.y)]).toEqual([20, 20]);

  await toggle.click();
  const open = tools.getByRole('button', { name: '지도 단추 펼치기' });
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  for (const name of ['위치 지정', '무악재역', '현재 위치로 이동']) await expect(page.getByRole('button', { name, exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: '지도 확대' })).toBeVisible(); // 지도 확대는 오른쪽 아래에 늘 있습니다.
  await page.reload(); // 접은 상태를 기억합니다.
  await expect(tools.getByRole('button', { name: '지도 단추 펼치기' })).toBeVisible();
  // 키운 지도에서도 접고 펼칩니다.
  await page.getByRole('button', { name: '지도 확대' }).click();
  await expect(page.getByRole('button', { name: '지도 작게' })).toBeVisible();
  await tools.getByRole('button', { name: '지도 단추 펼치기' }).click();
  for (const name of ['위치 지정', '무악재역', '현재 위치로 이동']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await tools.getByRole('button', { name: '지도 단추 접기' }).click();
  for (const name of ['위치 지정', '무악재역', '현재 위치로 이동']) await expect(page.getByRole('button', { name, exact: true })).toBeHidden();
  await page.getByRole('button', { name: '지도 작게' }).click();
  await expect(page.getByRole('button', { name: '지도 확대' })).toBeVisible();
});