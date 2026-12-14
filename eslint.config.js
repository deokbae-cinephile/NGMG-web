import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'playwright-report', 'test-results', 'supabase/functions', 'eslint.config.js', 'public/sw.js', 'scripts/*.mjs'] }, // 알림 함수는 Deno에서 돌아 따로 둡니다. JS 설정·스크립트는 타입 인식 검사 제외.
  js.configs.recommended,
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    // 타입 인식 규칙: any 타입의 사용(대입·호출·반환·인수)을 잡아 typecheck와 같은 수준의 검사를 lint에서도 합니다.
    languageOptions: {
      parserOptions: {
        projectService: true,
        allowDefaultProject: ['*.config.ts', '*.config.js', 'scripts/*.mjs'],
        extraFileExtensions: ['.js', '.mjs', '.cjs'],
      },
    },
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-declaration-merging': 'error',
      // 기다리지 않은 약속(오류가 조용히 사라짐)과, 값이 없는 자리에 넘긴 약속을 잡습니다.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      // 타입이 이미 맞아 필요 없는 단언(as, !)은 쓰지 않습니다.
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
    },
  },
);
