import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ErrorBoundary } from './error-boundary';

/** 렌더링 중에 오류를 던지는 자식. 바운더리가 이를 받아야 한다. */
const Broken = () => {
  throw new Error('테스트 오류');
};

describe('ErrorBoundary', () => {
  it('오류가 없는 자식은 그대로 보여 준다', () => {
    render(
      <ErrorBoundary>
        <p>정상 화면</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('정상 화면')).toBeTruthy();
  });

  it('자식이 오류를 던지면 기본 안내와 새로고침 단추를 보여 준다', () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('화면을 표시하지 못했습니다.');
    expect(screen.getByRole('button', { name: '새로고침' })).toBeTruthy();
  });

  it('fallback을 주면 기본 안내 대신 그 내용을 보여 준다', () => {
    render(
      <ErrorBoundary fallback={<p>창 내용을 불러오지 못했습니다.</p>}>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByText('창 내용을 불러오지 못했습니다.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('한 자식의 오류가 다른 자식으로 퍼지지 않고 그 안에서만 안내를 보여 준다', () => {
    render(
      <div>
        <ErrorBoundary>
          <Broken />
        </ErrorBoundary>
        <p>인접 화면</p>
      </div>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('인접 화면')).toBeTruthy();
  });
});