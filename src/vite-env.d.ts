/// <reference types="vite/client" />

// Vite는 기본으로 ImportMetaEnv에 [key: string]: any 인덱스 시그니처를 두므로,
// 커스텀 VITE_* 변수는 any로 취급된다. 여기에 실제 타입을 선언해 no-unsafe-* 규칙을 통과시킨다.
interface ImportMetaEnv {
  /** Supabase REST 주소 */
  readonly VITE_SUPABASE_URL: string | undefined;
  /** Supabase 공개 키(anonymous) */
  readonly VITE_SUPABASE_ANON_KEY: string | undefined;
  /** 카카오 지도 자바스크립트 키 */
  readonly VITE_KAKAO_MAP_KEY: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}