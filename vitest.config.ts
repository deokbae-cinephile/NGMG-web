import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 빌드할 때 vite.config.ts가 넣는 값(src/shared/config). 테스트에서는 고정된 값을 씁니다.
  define: { __APP_VERSION__: JSON.stringify('0.0.0-test'), __BUILD_DATE__: JSON.stringify('2026.01.01') },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
    env: {
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    },
    deps: {
      interopDefault: true,
    },
  },
  css: {
    modules: {
      localsConvention: 'camelCase',
    },
  },
});
