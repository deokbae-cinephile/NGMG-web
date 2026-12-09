// E2E: 지도 분류 필터(카테고리별 장소 걸러 보기)
import { expect, test } from '@playwright/test';
import { acceptDialogs, fakeBackend, seed } from './support';

acceptDialogs();

test('지도: 분류 필터는 아이콘 단추를 붙여 한 덩어리로 놓는다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  const group = page.getByRole('group', { name: '분류' });
  const buttons = group.getByRole('button');
  await expect(buttons).toHaveCount(5);
  for (const name of ['전체', '낚시', '맛집', '숙박', '기타']) await expect(group.getByRole('button', { name, exact: true })).toHaveText('');
  const boxes = await buttons.evaluateAll((items) => items.map((item) => item.getBoundingClientRect()));
  boxes.slice(1).forEach((box, index) => expect(Math.round(box.left)).toBe(Math.round(boxes[index]!.right) - 1)); // 선 1px을 겹쳐 붙임
  await group.getByRole('button', { name: '맛집' }).click();
  await expect(group.getByRole('button', { name: '맛집' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('list', { name: '장소 목록' }).getByRole('listitem')).toHaveCount(1);
});

test('분류 필터: 터치 화면에서도 알 수 있게 고른 분류 이름을 글자로 보여 준다', async ({ page }) => {
  await fakeBackend(page, seed());
  await page.goto('./');
  const group = page.getByRole('group', { name: '분류', exact: true });
  await expect(group.locator('legend')).toHaveText('분류 · 전체');
  await group.getByRole('button', { name: '기타' }).click();
  await expect(group.locator('legend')).toHaveText('분류 · 기타');
});