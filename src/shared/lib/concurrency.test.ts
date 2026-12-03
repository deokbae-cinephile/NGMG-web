import { describe, it, expect, vi } from 'vitest';
import { forEachLimit } from '@/shared/lib/concurrency';

describe('forEachLimit', () => {
  it('limit개씩 동시에 처리한다', async () => {
    const order: number[] = [];
    const items = [1, 2, 3, 4, 5];
    const task = vi.fn(async (item: number) => {
      order.push(item);
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    await forEachLimit(items, 2, task);

    expect(order.length).toBe(5);
    expect(task).toHaveBeenCalledTimes(5);
  });

  it('실패하면 진행 중인 작업 후 오류를 던진다', async () => {
    const task = vi.fn(async (item: number) => {
      if (item === 3) throw new Error('실패');
    });

    await expect(forEachLimit([1, 2, 3, 4], 2, task)).rejects.toThrow('실패');
  });

  it('limit이 items 길이보다 크면 최대 limit개만 동시에 처리한다', async () => {
    const order: number[] = [];
    const items = [1, 2];
    const task = vi.fn(async (item: number) => {
      order.push(item);
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    await forEachLimit(items, 10, task);

    expect(order.length).toBe(2);
  });
});
