// E2E: 장소 관리(추가·수정·삭제, 목록 표시)
import { expect, test, type Route } from '@playwright/test';
import { acceptDialogs, expectAccessible, expectFits, fakeBackend, LONG_NAME, seed } from './support';

acceptDialogs();

test('장소: 수정하고 삭제한다', async ({ page }) => {
  const db = await fakeBackend(page, seed());
  await page.goto('./place?id=p2');
  await expect(page.getByRole('heading', { name: '바다횟집', exact: true })).toBeVisible();
  await expect(page.getByText(/\d+\.\d{5}, \d+\.\d{5}/)).toHaveCount(0); // 상세에도 좌표를 쓰지 않습니다.
  await expectFits(page);
  await expectAccessible(page);

  await page.getByRole('button', { name: '장소 수정' }).click();
  const dialog = page.getByRole('dialog', { name: '장소 수정' });
  await dialog.getByLabel('이름').fill('');
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(dialog.getByText('이름을 입력해 주세요.')).toBeVisible();
  await dialog.getByLabel('이름').fill('푸른바다횟집');
  await expect(dialog.getByLabel('위도')).toHaveCount(0); // 위도·경도는 보이지 않습니다(사용자 요청).
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: '푸른바다횟집', exact: true })).toBeVisible();

  // 지운 뒤 지도로 가기 전에 '장소를 찾을 수 없습니다'가 잠깐이라도 보이면 기록합니다.
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.body.textContent?.includes('장소를 찾을 수 없습니다')) (window as unknown as { __missingShown: boolean }).__missingShown = true;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.getByRole('button', { name: '장소 삭제' }).click();
  await expect(page.getByRole('heading', { name: '내 장소', exact: true })).toBeVisible();
  expect(db.places!.map((item) => item.id)).not.toContain('p2');
  expect(await page.evaluate(() => (window as unknown as { __missingShown?: boolean }).__missingShown ?? false)).toBe(false);
});

test('장소: 긴 이름도 화면을 넘치지 않는다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.getByRole('button', { name: new RegExp(LONG_NAME) }).first()).toBeVisible();
  await expectFits(page);
  // 목록의 긴 이름은 한 줄로 줄입니다(오른쪽 사진과 겹치지 않게).
  const title = page.getByRole('list', { name: '장소 목록' }).locator(`[title="${LONG_NAME}"]`);
  expect(await title.evaluate((node) => node.scrollWidth > node.clientWidth && getComputedStyle(node).textOverflow === 'ellipsis')).toBe(true);
  await page.goto('./place?id=p3');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectFits(page);
});

test('지도: 장소를 빠르게 두 번 저장해도 하나만 생기고, 핀 팝업과 지도 전환 이름이 동작한다', async ({ page }) => {
  const db = await fakeBackend(page, seed());
  await page.goto('./');
  // 위치 없이 저장하면 위치를 고르라고 안내합니다.
  await page.getByRole('button', { name: '장소 추가' }).click();
  let dialog = page.getByRole('dialog', { name: '새 장소' });
  await dialog.getByLabel('이름').fill('새 포인트');
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(dialog.getByRole('alert')).toContainText('위치가 없습니다');
  await expect(page.getByRole('button', { name: '지도에서 위치 옮기기' })).toHaveCount(0); // 위치 옮기기 기능은 없앴습니다.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // 지도를 눌러 위치를 지정하면 위도·경도가 채워진 새 장소 창이 열립니다.
  await page.getByRole('button', { name: '위치 지정', exact: true }).click();
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.getByTestId('map').click({ position: { x: box.width * 0.75, y: box.height * 0.45 } }); // 지도 단추·핀이 없는 자리
  dialog = page.getByRole('dialog', { name: '새 장소' });
  await dialog.getByLabel('이름').fill('새 포인트');
  await dialog.getByRole('button', { name: '저장' }).dblclick();
  await expect(dialog).toBeHidden();
  expect(db.places).toHaveLength(4);

  await page.getByRole('button', { name: '거문도 방파제 (낚시) 선택' }).click(); // 같은 지점의 핀은 옆으로 벌려 놓아 모두 눌립니다.
  const popup = page.getByRole('group', { name: '거문도 방파제 정보' });
  await expect(popup.getByText('전남 여수시 삼산면')).toBeVisible();
  await expect(popup.getByRole('link', { name: '자세히 보기' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();

  await expect(page.getByRole('button', { name: /위성 지도|일반 지도/ })).toHaveCount(0); // 지도 종류 단추는 없앴습니다(사용자 요청).
});

test('장소를 지우면 잡은 물고기 사진 파일도 지운다', async ({ page }) => {
  const db = await fakeBackend(page, {
    ...seed(),
    fish_catches: [{ id: 'f1', record_id: 'r00', angler: '김 조사', species: '감성돔', length_cm: 30, photo_path: 'r00/fish.jpg', position: 0 }],
  });
  await page.goto('./place?id=p1');
  await page.getByRole('button', { name: '장소 삭제' }).click();
  await expect(page.getByRole('button', { name: '장소 추가' })).toBeVisible();
  expect(db.removedFiles).toContain('r00/fish.jpg');
});

test('장소 추가 창: 폼 코드를 받지 못하면(오프라인 등) 앱 전체가 아니라 창 안에서 알리고, 창은 닫을 수 있다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.route(/\/assets\/place-form-[^/]+\.js$/, (route) => route.abort());
  await page.goto('./');
  await page.getByRole('button', { name: '장소 추가' }).click();
  const dialog = page.getByRole('dialog', { name: '새 장소' });
  await expect(dialog.getByRole('alert')).toContainText('창 내용을 불러오지 못했습니다.');
  await expect(page.getByRole('heading', { name: '내 장소 지도' })).toBeAttached(); // 지도 화면은 그대로입니다.
  await dialog.getByRole('button', { name: '닫기' }).click();
  await expect(dialog).toBeHidden();
});

test('맛집: 오늘이 휴무 요일이면 목록·말풍선·상세에 오늘 휴무를 띄운다', async ({ page }) => {
  const base = seed();
  const today = new Date().getDay();
  base.places = base.places!.map((item) => (item.id === 'p2' ? { ...item, closed_days: [today] } : item.id === 'p1' ? { ...item, closed_days: [(today + 1) % 7] } : item));
  await fakeBackend(page, base);
  await page.goto('./');
  const list = page.getByRole('list', { name: '장소 목록' });
  await expect(list.getByRole('listitem').filter({ hasText: '바다횟집' }).getByText('오늘 휴무')).toBeVisible();
  await expect(list.getByRole('listitem').filter({ hasText: '거문도 방파제' }).getByText('오늘 휴무')).toHaveCount(0);
  await list.getByRole('button', { name: /^바다횟집/ }).click();
  await expect(page.getByRole('group', { name: '바다횟집 정보' }).getByText('오늘 휴무')).toBeVisible();
  await page.goto('./place?id=p2');
  await expect(page.getByText('오늘 휴무')).toBeVisible();
  await expectAccessible(page);
});

test('폐점: 낚시 장소도 폐점으로 저장하면 목록·상세에 폐점을 띄우고 새 기록 추가를 숨긴다', async ({ page }) => {
  const db = await fakeBackend(page, seed());
  await page.goto('./place?id=p1');
  await expect(page.getByRole('button', { name: '기록 추가' })).toBeVisible();
  await page.getByRole('button', { name: '장소 수정' }).click();
  const dialog = page.getByRole('dialog', { name: '장소 수정' });
  await dialog.getByRole('checkbox', { name: '폐점' }).check();
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(dialog).toBeHidden();
  expect(db.places!.find((item) => item.id === 'p1')).toMatchObject({ closed: true });
  await expect(page.getByText('폐점', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '기록 추가' })).toHaveCount(0);
  await expectAccessible(page);
  await page.goto('./');
  await expect(page.getByRole('list', { name: '장소 목록' }).getByRole('listitem').filter({ hasText: '거문도 방파제' }).getByText('폐점', { exact: true })).toBeVisible();
});

test('장소: 분류에 숙박·기타가 있고, 맛집은 영업시간과 휴무 요일을 저장해 보여 준다', async ({ page }) => {
  const db = await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.getByRole('group', { name: '분류' }).getByRole('button')).toHaveCount(5);
  expect(await page.getByRole('group', { name: '분류' }).getByRole('button').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))).toEqual(['전체', '낚시', '맛집', '숙박', '기타']);
  await page.goto('./place?id=p2');
  await page.getByRole('button', { name: '장소 수정' }).click();
  const dialog = page.getByRole('dialog', { name: '장소 수정' });
  await expect(dialog.getByRole('radio', { name: '숙박' })).toBeVisible();
  await dialog.getByLabel('여는 시각').fill('11:00');
  await dialog.getByLabel('닫는 시각').fill('21:30');
  await dialog.getByRole('group', { name: '휴무 요일' }).getByLabel('월').check();
  await dialog.getByRole('group', { name: '휴무 요일' }).getByLabel('화').check();
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(dialog).toBeHidden();
  expect(db.places!.find((item) => item.id === 'p2')).toMatchObject({ open_time: '11:00', close_time: '21:30', closed_days: [1, 2] });
  await expect(page.getByText('11:00–21:30 · 월·화 휴무')).toBeVisible();
  // 낚시 장소에는 영업 정보 칸이 없습니다.
  await page.goto('./place?id=p1');
  await page.getByRole('button', { name: '장소 수정' }).click();
  await expect(page.getByRole('dialog', { name: '장소 수정' }).getByLabel('여는 시각')).toHaveCount(0);
});

test('장소 목록: 사진은 이름 왼쪽에 있고, 사진이 없는 장소는 분류별 기본 이미지를 넣는다', async ({ page }) => {
  const base = seed();
  base.places = base.places!.map((item) => (item.id === 'p2' ? { ...item, photo_path: 'p2/photo.jpg' } : item));
  await fakeBackend(page, base);
  await page.goto('./');
  const list = page.getByRole('list', { name: '장소 목록' });
  const withPhoto = list.getByRole('listitem').filter({ hasText: '바다횟집' });
  const noPhoto = list.getByRole('listitem').filter({ hasText: '거문도 방파제' });
  const photo = (await withPhoto.locator('img').boundingBox())!;
  const title = (await withPhoto.getByText('바다횟집', { exact: true }).boundingBox())!;
  expect(photo.x + photo.width).toBeLessThanOrEqual(title.x); // 사진 + 이름 순서
  const fallback = (await noPhoto.locator('.default-image').boundingBox())!;
  expect([Math.round(fallback.width), Math.round(fallback.height)]).toEqual([Math.round(photo.width), Math.round(photo.height)]); // 같은 크기 자리
  await expect(noPhoto.locator('.default-image')).toHaveAttribute('aria-hidden', 'true');
  await expect(noPhoto.locator('.default-image svg')).toHaveCount(1); // 분류(낚시) 아이콘
});

test('장소 목록: 이름이 길어도 분류·평점 태그와 같은 줄에 두고 이름만 말줄임해, 모든 장소가 이름 + 주소 두 줄이다', async ({ page }) => {
  await fakeBackend(page, { ...seed(), records: [{ id: 'r1', place_id: 'p3', visited_on: '2026-10-01', rating: 4 }] });
  await page.goto('./');
  const list = page.getByRole('list', { name: '장소 목록' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  for (const item of await list.getByRole('listitem').all()) {
    const lines = await item.getByRole('button').first().evaluate((button) => {
      const title = button.querySelector('[title]')!;
      const row = title.parentElement!;
      const tops = [...row.children].map((child) => Math.round(child.getBoundingClientRect().top + child.getBoundingClientRect().height / 2));
      return { sameLine: Math.max(...tops) - Math.min(...tops) <= 2, rows: button.querySelectorAll(':scope > span:last-child > span').length };
    });
    expect(lines.sameLine).toBe(true); // 태그가 다음 줄로 내려가지 않습니다.
    expect(lines.rows).toBe(2); // 이름 줄 + 주소 줄
  }
});

test('장소 상세: 장소 목록을 받지 못하면 없는 장소라고 하지 않고 다시 불러오게 한다', async ({ page }) => {
  await fakeBackend(page, seed());
  const fail = (route: Route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  await page.route('**/fake-supabase/rest/v1/places**', fail);
  await page.goto('./place?id=p1');
  await expect(page.getByRole('heading', { name: '장소를 불러오지 못했습니다' })).toBeVisible();
  await expect(page.getByText('장소를 찾을 수 없습니다')).toHaveCount(0);
  await page.unroute('**/fake-supabase/rest/v1/places**', fail); // 서버가 돌아옴
  await page.getByRole('button', { name: '다시 불러오기' }).click();
  await expect(page.getByRole('heading', { name: '거문도 방파제', exact: true })).toBeVisible();
});
