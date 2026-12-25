import { describe, expect, it } from 'vitest';
import { redact } from './errors';

describe('redact', () => {
  it('주소의 쿼리를 지우고 경로와 줄 번호는 남긴다', () => {
    expect(redact('Failed: https://x.supabase.co/rest/v1/records?memo=ilike.비밀 (status 500)')).toBe('Failed: https://x.supabase.co/rest/v1/records (status 500)');
    expect(redact('at f (https://ngmg.kr/assets/app-1a2b.js:1:2345)')).toBe('at f (https://ngmg.kr/assets/app-1a2b.js:1:2345)');
  });

  it('괄호가 든 쿼리와, 본문 속 주소도 남기지 않는다', () => {
    expect(redact('Failed: https://x/rest?memo=(private)hidden&name=Alice')).toBe('Failed: https://x/rest');
    expect(redact('Unexpected token, "비밀 https://x?q=a" is not valid JSON')).not.toContain('비밀');
  });

  it('아주 긴 글은 통째로 빼고 바로 끝난다', () => {
    const started = performance.now();
    expect(redact(`비밀${'x'.repeat(200_000)}`)).not.toContain('비밀');
    redact('x'.repeat(8000));
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('토큰과 이메일을 가린다', () => {
    expect(redact('Bearer eyJhbGciOi.eyJzdWIiOi.c2ln-_x for angler.kim@example.co.kr')).toBe('Bearer [토큰] for [이메일]');
  });

  it('읽지 못한 응답 본문을 가린다', () => {
    let message = '';
    try {
      JSON.parse('거문도 비밀 포인트');
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('거문도');
    expect(redact(message)).not.toContain('거문도');
  });

  it('보통 오류 글은 그대로 둔다', () => {
    const text = "Cannot read properties of undefined (reading 'photo_url')";
    expect(redact(text)).toBe(text);
  });
});
