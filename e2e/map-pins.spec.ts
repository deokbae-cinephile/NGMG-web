// E2E: 지도 핀(색·모양·클러스터, 평점별 표시)
import { expect, test } from '@playwright/test';
import { acceptDialogs, expectAccessible, fakeBackend, LONG_NAME, place, seed } from './support';

acceptDialogs();

test('지도: 평점에 따라 핀 색이 바뀌고 숫자로도 보여 준다', async ({ page }) => {
  await fakeBackend(page, {
    ...seed(),
    records: [
      { id: 'a', place_id: 'p1', visited_on: '2026-10-01', rating: 5 },
      { id: 'b', place_id: 'p1', visited_on: '2026-10-02', rating: 4 },
      { id: 'c', place_id: 'p2', visited_on: '2026-10-03', rating: 2 },
    ],
  });
  await page.goto('./');
  const pin = page.getByRole('button', { name: /거문도 방파제 \(낚시\) 선택, 평점 4\.5$/ });
  await expect(pin).toHaveClass(/rate-4/);
  await expect(pin.locator('.pin-score')).toHaveText('4.5');
  await expect(page.getByRole('button', { name: /바다횟집 \(맛집\) 선택, 평점 2\.0$/ })).toHaveClass(/rate-2/);
  const none = page.getByRole('button', { name: new RegExp(`${LONG_NAME} \\(낚시\\) 선택$`) });
  await expect(none).not.toHaveClass(/rate-/);
  await pin.click();
  await expect(page.getByRole('group', { name: '거문도 방파제 정보' }).getByText('4.5')).toBeVisible();
  // 장소 목록은 늘 평점 높은 순이고, 평점이 없는 장소는 뒤에 옵니다.
  const items = page.getByRole('list', { name: '장소 목록' }).getByRole('listitem');
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText('거문도 방파제');
  await expect(items.nth(1)).toContainText('바다횟집');
  await expect(items.nth(2)).toContainText(LONG_NAME);
  await expect(page.getByLabel('정렬')).toHaveCount(0);
  await expectAccessible(page);
});

test('지도: 평균 5점 장소에도 색이 있다', async ({ page }) => {
  await fakeBackend(page, { ...seed(), records: [{ id: 'a', place_id: 'p1', visited_on: '2026-10-01', rating: 5 }] });
  await page.goto('./');
  await expect(page.getByRole('button', { name: /거문도 방파제 \(낚시\) 선택, 평점 5\.0$/ })).toHaveClass(/rate-5/);
});

test('지도: 핀은 지도에 올릴 때부터 핀 모양이고, 분류는 낚시·맛집·숙박·기타다', async ({ page }) => {
  const base = seed();
  await fakeBackend(page, { ...base, places: [...base.places!, place('p9', '예전 기타 장소', 'etc')] });
  await page.goto('./');
  await expect(page.locator('.pin').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^예전 기타 장소 \(기타\) 선택/ })).toBeVisible(); // 예전에 기타로 저장한 장소도 핀은 남습니다.
  // 카카오 지도는 올리는 순간 핀 크기를 재어 기준점을 정합니다. 그때 핀 모양 클래스가 없으면 핀이 오른쪽 아래로 어긋납니다.
  const classes = await page.evaluate(() => (window as unknown as { __overlayClasses: string[] }).__overlayClasses);
  const pins = classes.filter((name) => name !== '' && !name.includes('map-popup'));
  expect(pins.length).toBeGreaterThan(0);
  for (const name of classes.filter((item) => !item.includes('pin-base'))) if (name) expect(name).toMatch(/\bpin pin-(fishing|restaurant|lodging|etc)\b/);
  const filters = page.getByRole('group', { name: '분류' });
  await expect(filters.getByRole('button')).toHaveCount(5);
  expect(await filters.getByRole('button').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))).toEqual(['전체', '낚시', '맛집', '숙박', '기타']); // 숙박·기타를 다시 더했습니다(사용자 요청).
});

test('무악재역 핀도 다른 핀처럼 누르면(터치 포함) 고르고 말풍선이 뜬다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  const pin = page.getByRole('button', { name: '무악재역 (기준 위치) 선택' });
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: '무악재역 정보' })).toBeVisible();
  await expect(page.getByRole('group', { name: '지도 단추' }).getByRole('button', { name: '무악재역', exact: true })).toHaveAttribute('aria-pressed', 'true');
});