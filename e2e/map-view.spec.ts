// E2E: 지도 화면(확대·레이아웃·사진 지도, 탐색 기록)
import { expect, test, type Locator } from '@playwright/test';
import { acceptDialogs, expectAccessible, expectFits, fakeBackend, seed } from './support';

acceptDialogs();

test('사진 지도: 장소 상세에서 잡은 물고기 사진을 모아 보고, 지도 말풍선에는 사진을 넣지 않는다', async ({ page }) => {
  const base = seed();
  await fakeBackend(page, {
    ...base,
    // 다른 장소(p3)에서 가장 최근에 잡은 사진은 p1의 사진 모음에 나오면 안 됩니다.
    records: [...base.records!, { id: 'r-other', place_id: 'p3', visited_on: '2026-10-31', catches: '', memo: '' }],
    fish_catches: [
      { id: 'f0', record_id: 'r-other', angler: '김 조사', species: '참돔', length_cm: 50, position: 0, photo_path: 'r-other/fish-0.jpg' },
      { id: 'f1', record_id: 'r00', angler: '김 조사', species: '감성돔', length_cm: 38, position: 0, photo_path: 'r00/fish-1.jpg' },
      { id: 'f2', record_id: 'r05', angler: '류 조사', species: '볼락', length_cm: 21, position: 0, photo_path: 'r05/fish-2.jpg' },
      { id: 'f3', record_id: 'r06', angler: '류 조사', species: '우럭', length_cm: 25, position: 0, photo_path: null },
      { id: 'f4', record_id: 'r07', angler: '김 조사', species: '볼락', length_cm: 18, position: 0, photo_path: 'r07/fish-4.jpg' },
      { id: 'f5', record_id: 'r08', angler: '김 조사', species: '볼락', length_cm: 19, position: 0, photo_path: 'r08/fish-5.jpg' },
    ],
  });
  await page.goto('./place?id=p1');
  const section = page.getByRole('region', { name: '잡은 물고기 사진' });
  await expect(section.getByRole('img')).toHaveCount(4); // 사진이 없는 우럭은 빠집니다.
  await expect(section.getByRole('img').first()).toHaveAccessibleName(/감성돔 38cm 김 조사 2026년 10월 30일/); // 최근 순
  await expectFits(page);
  await expectAccessible(page);

  await page.goto('./');
  await page.getByRole('button', { name: /거문도 방파제 \(낚시\) 선택/ }).click();
  const popup = page.getByRole('group', { name: '거문도 방파제 정보' });
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('img')).toHaveCount(0); // 말풍선에는 사진을 넣지 않습니다(사용자 요청). 사진은 장소 상세에서 봅니다.
});

test('지도: 확대한 지도에서도 위치를 지정하고, 고르면 지도를 줄여 새 장소 창을 연다. 위치 지정 안내 문구는 없다', async ({ page }) => {
  const db = await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.locator('.pin').first()).toBeVisible();
  await page.getByRole('button', { name: '위치 지정', exact: true }).click();
  await expect(page.getByText(/지도에서 저장할 위치|키보드로는/)).toHaveCount(0); // 안내 문구는 사용자 요청으로 뺐습니다.
  await page.getByRole('button', { name: '위치 지정', exact: true }).click();

  await page.getByRole('button', { name: '지도 확대' }).click();
  const pick = page.getByRole('group', { name: '지도 단추' }).getByRole('button', { name: '위치 지정', exact: true });
  await expect(pick).toBeVisible();
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.getByTestId('map').click({ position: { x: box.width * 0.75, y: box.height * 0.45 } });
  const dialog = page.getByRole('dialog', { name: '새 장소' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('button', { name: '지도 작게' })).toHaveCount(0); // 지도를 줄이고 창을 엽니다.
  await dialog.getByLabel('이름').fill('확대 지도 포인트');
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(dialog).toBeHidden();
  expect(db.places!.some((item) => item.name === '확대 지도 포인트')).toBe(true);

  // 주소를 찾는 동안 지도를 줄여도 새 장소 창은 열립니다.
  await page.evaluate(() => {
    // 가짜 지도의 주소 찾기를 붙잡아 두었다가 window.releaseAddress()로 끝냅니다.
    const w = window as unknown as { kakao: { maps: { services: { Geocoder: { prototype: { coord2Address: (...args: unknown[]) => void } } } } }; releaseAddress: () => void };
    const proto = w.kakao.maps.services.Geocoder.prototype;
    const original = proto.coord2Address;
    proto.coord2Address = function (this: unknown, ...args: unknown[]) {
      w.releaseAddress = () => original.apply(this, args);
    };
  });
  await page.getByRole('button', { name: '지도 확대' }).click();
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('map').click({ position: { x: box.width * 0.3, y: box.height * 0.7 } }); // 방금 저장한 핀이 없는 자리
  await page.getByRole('button', { name: '지도 작게' }).click();
  await expect(page.getByRole('button', { name: '지도 작게' })).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { releaseAddress: () => void }).releaseAddress());
  await expect(page.getByRole('dialog', { name: '새 장소' })).toBeVisible();
});

test('지도: 지도 확대는 지도를 화면 전체로, 목록 확대는 목록이 지도 위를 채우고, 작게 단추나 Esc로 돌아온다', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', '사파리는 단추를 클릭해도 초점을 주지 않아(키보드로 누를 때만) 클릭 뒤 초점 검사가 맞지 않습니다. 크로미움 프로젝트가 검사합니다.');
  await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.locator('.pin').first()).toBeVisible();
  const viewport = page.viewportSize()!;
  await page.getByRole('button', { name: '지도 확대' }).click();
  const map = page.getByRole('region', { name: '장소 지도' });
  await expect.poll(async () => Math.round((await map.boundingBox())!.height)).toBe(viewport.height);
  await expect(page.getByRole('button', { name: '지도 작게' })).toBeFocused();
  // 지도 작게 단추가 머리글·하단 메뉴에 가리지 않고 눌립니다(가려지면 click이 실패합니다).
  await page.getByRole('button', { name: '지도 작게' }).click({ timeout: 3000 });
  await expect(page.getByRole('button', { name: '지도 작게' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '지도 확대' })).toBeFocused();
  await expect.poll(async () => Math.round((await map.boundingBox())!.height)).toBeLessThan(viewport.height);
  await page.getByRole('button', { name: '지도 확대' }).click();
  // 확대한 지도가 머리글과 하단 메뉴까지 덮습니다. inert는 elementFromPoint에서 건너뛰므로 잠시 풀고 실제로 그려진 맨 위 요소를 봅니다.
  const covered = async (target: Locator) =>
    target.evaluate((element) => {
      const blocked = [...document.querySelectorAll('[inert]')];
      blocked.forEach((node) => node.removeAttribute('inert'));
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      blocked.forEach((node) => node.setAttribute('inert', ''));
      return Boolean(hit?.closest('.map-expanded'));
    });
  expect(await covered(page.getByRole('navigation', { name: '주요 메뉴' }))).toBe(true);
  expect(await covered(page.getByRole('banner'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '지도 작게' })).toHaveCount(0);
  expect((await map.boundingBox())!.height).toBeLessThan(viewport.height);

  await page.getByRole('button', { name: '목록 확대' }).click();
  const list = page.getByRole('list', { name: '장소 목록' });
  // 목록 확대에는 따로 '목록 작게' 단추가 없고, 눌린 목록 확대 단추를 다시 누르면 줄어듭니다.
  await expect(page.getByRole('button', { name: '목록 작게' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '목록 확대' })).toBeFocused();
  await expect(page.getByRole('button', { name: '목록 확대' })).toHaveAttribute('aria-pressed', 'true');
  const pane = page.locator('.list-expanded');
  await expect.poll(async () => Math.round((await pane.boundingBox())!.height)).toBe(viewport.height);
  await expect(list).toBeVisible();
  await expectAccessible(page);
  // 목록에서 장소를 고르면 목록을 줄이고 지도에서 그 장소를 보여 줍니다.
  await list.getByRole('button', { name: /^거문도 방파제/ }).click();
  await expect(page.locator('.list-expanded')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '목록 확대' })).not.toBeFocused(); // 다른 작업으로 넘어갈 때는 초점을 돌리지 않습니다.
  const popup = page.getByRole('group', { name: '거문도 방파제 정보' });
  await expect(popup).toBeVisible();

  // 확대 중 Esc는 확대만 닫고 고른 장소는 그대로 둡니다. Tab 초점은 확대 화면 밖(가려진 단추)으로 나가지 않습니다.
  await page.getByRole('button', { name: '지도 확대' }).click();
  await expect(page.getByRole('button', { name: '지도 작게' })).toBeFocused();
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.map-expanded')) || document.activeElement === document.body)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.map-expanded')).toHaveCount(0);
  await expect(popup).toBeVisible();
  await expect(page.locator('[inert]')).toHaveCount(0);

  // 지도 확대 단추는 확대한 뒤에도 같은 자리에서 '지도 작게'로 바뀝니다(토글).
  const toggle = page.getByRole('button', { name: '지도 확대' });
  const before = (await toggle.boundingBox())!;
  await toggle.click();
  const shrink = page.getByRole('button', { name: '지도 작게' });
  const after = (await shrink.boundingBox())!;
  const mapBox = (await map.boundingBox())!;
  // 지도 칸 안에서 오른쪽·아래로부터 같은 거리에 있습니다.
  expect(Math.round(mapBox.x + mapBox.width - (after.x + after.width))).toBe(20); // 목록 위 단추처럼 가장자리에서 20px
  expect(Math.round(before.width)).toBe(Math.round(after.width));
  await shrink.click();
  await expect(page.getByRole('button', { name: '지도 확대' })).toBeVisible();
});

test('지도: 확대 중 뒤로 가기는 다른 화면으로 가지 않고 확대만 닫는다. 작게 단추로 닫으면 뒤로 가기는 원래대로 이전 화면이다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./stats');
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('link', { name: '지도' }).click();
  await expect(page).toHaveTitle('지도 | 낚고먹고');
  // 확대 상태: 지도는 '지도 작게' 단추가 보이고, 목록은 목록 확대 단추가 눌려 있습니다.
  const opened = {
    map: async (open: boolean) => (open ? expect(page.getByRole('button', { name: '지도 작게' })).toBeVisible() : expect(page.getByRole('button', { name: '지도 작게' })).toHaveCount(0)),
    list: async (open: boolean) => expect(page.getByRole('button', { name: '목록 확대' })).toHaveAttribute('aria-pressed', String(open)),
  };
  for (const [open, kind] of [['지도 확대', 'map'], ['목록 확대', 'list']] as const) {
    await page.getByRole('button', { name: open }).click();
    await opened[kind](true);
    await page.goBack();
    await opened[kind](false);
    await expect(page).toHaveTitle('지도 | 낚고먹고');
    // 앞으로 가기는 확대를 다시 열고, 다시 뒤로 가면 닫습니다.
    await page.goForward();
    await opened[kind](true);
    await page.goBack();
    await opened[kind](false);
  }
  // 목록 확대에서 장소를 빠르게 두 번 눌러도 뒤로 가기는 한 번만 보내 지도 화면에 남습니다.
  await page.getByRole('button', { name: '목록 확대' }).click();
  await page.getByRole('list', { name: '장소 목록' }).getByRole('button', { name: /^거문도 방파제/ }).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await expect(page.getByRole('button', { name: '목록 확대' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page).toHaveTitle('지도 | 낚고먹고');
  await page.waitForTimeout(300);
  await expect(page).toHaveTitle('지도 | 낚고먹고');
  // 작게 단추로 닫으면 쌓인 기록도 지워, 뒤로 가기 한 번에 이전 화면(통계)으로 갑니다.
  await page.getByRole('button', { name: '지도 확대' }).click();
  await page.getByRole('button', { name: '지도 작게' }).click();
  await expect(page.getByRole('button', { name: '지도 작게' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '지도 확대' })).toBeFocused();
  await page.goBack();
  await expect(page).toHaveTitle('통계 | 낚고먹고');
});

test('지도가 가장 낮아도(가로 휴대폰) 왼쪽 위 지도 단추와 오른쪽 아래 지도 확대 단추가 겹치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await fakeBackend(page, seed());
  await page.goto('./');
  const tools = (await page.getByRole('group', { name: '지도 단추' }).boundingBox())!;
  const corner = (await page.getByRole('button', { name: '지도 확대' }).boundingBox())!;
  const weather = (await page.getByRole('status').filter({ hasText: /날씨/ }).boundingBox())!;
  const map = (await page.getByRole('region', { name: '장소 지도' }).boundingBox())!;
  expect(tools.y + tools.height).toBeLessThanOrEqual(map.y + map.height); // 펼친 단추 묶음이 지도 안에 들어갑니다.
  expect(corner.y).toBeGreaterThanOrEqual(weather.y + weather.height);
});

test('지도 위 단추와 날씨 상자는 목록 위 단추(장소 추가)와 같은 높이(44px)다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  const add = (await page.getByRole('button', { name: '장소 추가' }).boundingBox())!;
  const tools = page.getByRole('group', { name: '지도 단추' });
  const boxes = await Promise.all([
    tools.getByRole('button', { name: '지도 단추 접기' }).boundingBox(),
    tools.getByRole('button', { name: '현재 위치로 이동' }).boundingBox(),
    page.getByRole('button', { name: '지도 확대' }).boundingBox(),
    page.getByRole('status').filter({ hasText: /날씨/ }).boundingBox(),
  ]);
  for (const box of boxes) expect(Math.round(box!.height)).toBe(Math.round(add.height));
  for (const box of boxes.slice(0, 3)) expect(Math.round(box!.width)).toBe(Math.round(add.width));
});

test('지도: 다른 화면에 다녀와도 지도를 새로 만들지 않고 다시 쓰며, 핀·위치 지정·내 위치가 그대로 동작한다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 34.5, longitude: 127.2 });
  const db = await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.locator('.pin').first()).toBeVisible();
  await page.getByRole('button', { name: '현재 위치로 이동' }).click();
  await expect(page.locator('.my-location')).toHaveCount(1);
  for (let round = 0; round < 2; round += 1) {
    await page.getByRole('link', { name: '도감' }).click();
    await expect(page.getByRole('heading', { name: '어종 도감' })).toBeAttached();
    await page.getByRole('link', { name: '지도', exact: true }).first().click();
    await expect(page.locator('.pin:not(.pin-base)')).toHaveCount(3);
  }
  expect(await page.evaluate(() => (window as unknown as { __maps: number }).__maps)).toBe(1);
  await expect(page.locator('.my-location')).toHaveCount(0); // 떠날 때 내 위치 점을 뗍니다(다시 눌러야 다시 찾음).
  await expect(page.locator('.pin-base')).toHaveCount(1); // 무악재역 핀도 하나만 있습니다.
  // 다시 연 지도에서도 위치를 지정해 새 장소 창을 엽니다.
  await page.getByRole('button', { name: '위치 지정', exact: true }).click();
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.getByTestId('map').click({ position: { x: box.width * 0.6, y: box.height * 0.5 } });
  await expect(page.getByRole('dialog', { name: '새 장소' })).toBeVisible();
  expect(db.places).toHaveLength(3);
});

test('지도: 현재 위치를 찾는 중에 다른 화면으로 가면, 늦게 온 위치는 버려 다시 연 지도에 점이 남지 않는다', async ({ page }) => {
  // 위치 응답을 0.8초 늦게 줍니다.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          setTimeout(() => success({ coords: { latitude: 34.5, longitude: 127.2, accuracy: 10 } } as GeolocationPosition), 800),
      },
    });
  });
  await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.locator('.pin').first()).toBeVisible();
  await page.getByRole('button', { name: '현재 위치로 이동' }).click();
  await page.getByRole('link', { name: '도감' }).click();
  await page.waitForTimeout(1200); // 그사이 위치 응답이 옵니다.
  await page.getByRole('link', { name: '지도', exact: true }).first().click();
  await expect(page.locator('.pin:not(.pin-base)')).toHaveCount(3);
  await expect(page.locator('.my-location')).toHaveCount(0);
});