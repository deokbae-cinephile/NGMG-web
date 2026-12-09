// E2E: 지도 검색(장소 찾기, 평점 응답 지연 처리)
import { expect, test } from '@playwright/test';
import { acceptDialogs, expectAccessible, expectFits, fakeBackend, seed } from './support';

acceptDialogs();

test('지도: 검색으로 장소를 추가하고, 분류 필터는 다른 메뉴에 다녀오면 전체로 돌아간다', async ({ page }) => {
  const db = await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.getByRole('button', { name: '거문도 방파제 (낚시) 선택' })).toBeVisible();
  await expect(page.getByRole('button', { name: '무악재역 (기준 위치) 선택' })).toBeVisible();
  await expectFits(page);
  await expectAccessible(page);

  await page.getByRole('button', { name: '장소 추가' }).click();
  const dialog = page.getByRole('dialog', { name: '새 장소' });
  await dialog.getByRole('searchbox', { name: '장소 검색' }).fill('백도');
  await dialog.getByRole('button', { name: '검색' }).click();
  await dialog.getByRole('button', { name: /백도 횟집/ }).click();
  await expect(dialog.getByLabel('이름')).toHaveValue('백도 횟집');
  await expect(dialog.getByRole('radio', { name: '맛집' })).toBeChecked();
  await expectFits(page);
  await expectAccessible(page);
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('button', { name: /백도 횟집/ }).first()).toBeVisible();
  expect(db.places).toHaveLength(4);

  await page.getByLabel('이름·주소로 찾기').fill('거문도');
  await expect(page.getByRole('status').last()).toHaveText('장소 1곳');
  await page.getByLabel('이름·주소로 찾기').clear();

  await page.getByRole('button', { name: '맛집', exact: true }).click();
  await expect(page.getByRole('button', { name: '거문도 방파제 (낚시) 선택' })).toBeHidden();
  // 다른 메뉴에 다녀오면 다시 '전체'에서 시작합니다.
  await page.getByRole('link', { name: '통계' }).first().click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(page.getByRole('heading', { name: '전체 통계' })).toBeVisible(); // 통계 화면이 다 뜬 뒤 지도로 돌아갑니다.
  await page.getByRole('link', { name: '지도' }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: '전체', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '거문도 방파제 (낚시) 선택' })).toBeVisible();
});

test('지도: 평점 응답이 늦어도 3초 뒤에는 이름순 목록을 보여 준다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.route(/\/rest\/v1\/rpc\/place_ratings/, () => undefined); // 평점 응답이 오지 않음
  await page.goto('./');
  await expect(page.getByText('평점을 불러오는 중이라 이름순으로 보여 줍니다.')).toBeVisible({ timeout: 6000 });
  await expect(page.getByRole('list', { name: '장소 목록' }).getByRole('listitem')).toHaveCount(3);
});

test('지도: 검색·분류를 바꿔도 핀 묶음은 분류마다 하나씩만 지도에 붙어 있다(예전 묶음이 쌓이지 않음)', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  await expect(page.locator('.pin').first()).toBeVisible();
  const search = page.getByRole('searchbox', { name: '이름·주소로 찾기' });
  for (const text of ['거', '거문', '거문도', '', '바다']) await search.fill(text);
  await page.getByRole('group', { name: '분류' }).getByRole('button', { name: '낚시' }).click();
  await page.getByRole('group', { name: '분류' }).getByRole('button', { name: '전체' }).click();
  await expect(page.locator('.pin:not(.pin-base)')).toHaveCount(1); // '바다'로 찾은 장소만 핀이 있습니다.
  expect(await page.evaluate(() => (window as unknown as { __clusterers: Set<unknown> }).__clusterers.size)).toBe(4);
});