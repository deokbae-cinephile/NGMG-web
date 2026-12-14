# AGENTS.md — ngmg-web

이 저장소는 낚시 일정·기록·도감, 통계 등을 관리하는 웹 앱입니다. 두 사람이 함께 사용하며, Supabase를 DB로 씁니다.

## 공통 규칙

- **언어:** 답변, 커밋 메시지, PR 본문, 코드 주석은 한국어와 영어만 씁니다. 중국어나 한자(중국어 문자, 번체·간체 포함)를 섞어 쓰지 않습니다. 코드·명령어·경로·식별자는 원래 언어로 둡니다.
- **Git:** `main`에 직접 커밋하지 않습니다. 최신 `main`에서 `feat/…`, `fix/…`, `docs/…` 같은 브랜치를 만들고 PR로 합칩니다. 커밋은 Conventional Commits(`feat: 한국어 요약`)를 따릅니다.
- **버전·기록:** Semantic Versioning(주.부.수), 변경은 `CHANGELOG.md`(Keep a Changelog)에 적습니다.
- 사용자의 진행 중인 작업을 건드리지 않고, 비밀값·`.env`를 커밋하지 않습니다.
- **작업 완료 시:** 테스트(`pnpm typecheck`, `pnpm lint`, `pnpm test`) 진행하고 기능 또는 단위별 커밋합니다.
- **병합 완료 시:** `documents/ROADMAP.md`에서 작업 내역을 업데이트합니다.
- **DB 마이그레이션:** 앱을 병합하기 전에 `supabase db push --remote`로 운영 DB에 먼저 적용합니다(없는 함수를 부르면 화면이 실패합니다).

## 명령

```bash
pnpm install          # 설치(pnpm 12, Node 24 이상)
pnpm dev              # 개발 서버
pnpm typecheck        # 타입 검사
pnpm lint             # 린트(eslint + steiger)
pnpm test             # 단위 테스트(Vitest)
pnpm test:e2e         # E2E(Playwright: 크로미움 3개 크기 + 아이폰 WebKit, axe 접근성 검사 포함)
pnpm build            # 운영 빌드(tsc + vite + spa-pages)
```

PR 전에 `typecheck`, `lint`, `test`, `test:e2e`, `build`를 로컬에서 돌립니다.

## 구조

```
src/
├─ app/        앱 진입(app.tsx), 첫 화면 로고(splash.tsx), 전역 스타일(styles/, 디자인 토큰은 base.css)
├─ pages/      FSD 페이지: login, map, place, schedule, stats, dex, gear, settings (react-router 대신 History API)
├─ widgets/    화면 단위로 조합하는 코드(app-shell 등)
├─ features/   한 기능의 폼: place-form, record-form, event-form, gear-form
├─ entities/   도메인 모델
└─ shared/     두 곳 이상에서 쓰는 코드: api(Supabase·인증·사진·오류 기록), lib(날짜·공휴일·라우터·저장 대기열), ui(공통 UI), config

e2e/           Playwright 시험, 가짜 서버(fake-server.ts), 데모(demo.ts)
public/        정적 파일(아이콘, 서비스 워커 sw.js, manifest)
scripts/       빌드 보조(spa-pages.mjs)
supabase/      DB 마이그레이션, Edge Function(notify, backup)
documents/     문서(development.md 개발 가이드, onboarding.md 코드 둘러보기, ROADMAP.md 로드맵, outbound-place-creation.md 기획안, images/ README 화면)
```

## 문서

- [README.md](README.md): 프로젝트 소개(주요 화면·기능·기술 스택·실행 방법). 템플릿 양식을 유지합니다.
- [documents/development.md](documents/development.md): 환경 변수, 서버 준비, 알림, 백업, 배포, 테스트, 디자인 토큰 등 개발 가이드.
- [documents/onboarding.md](documents/onboarding.md): 코드를 처음 보는 개발자를 위한 둘러보기.
- [CHANGELOG.md](CHANGELOG.md): 변경 기록. [CREDITS.md](CREDITS.md): 외부 자료의 출처.
- 문서를 옮기거나 이름을 바꾸면 위 링크와 앱 설정의 출처 링크(`src/pages/settings/ui/settings-page.tsx`)도 맞춥니다.

## 코드 규칙

- **TypeScript strict:** `any`·`as` 단언·`@ts-ignore`를 피합니다. 외부 입력은 검사 함수로 확인합니다.
- **구조:** FSD(Feature-Sliced Design)를 따르고 Steiger로 검사합니다. 한 화면에서만 쓰는 코드는 그 화면 슬라이스에 두고, 두 곳 이상에서 쓰게 되면 features·widgets로 올립니다.
- **Supabase:** `supabase-js` 대신 DB 클라이언트(`postgrest-js`)만 씁니다. 로그인은 작은 클라이언트로, 저장소는 서명 주소·올리기·요청을 직접 보냅니다.
- **사진:** 올릴 때 긴 변 1600px 원본과 480px 썸네일(`*.thumb.jpg`)을 함께 저장합니다.
- **라이브러리:** 경량화를 위해 필요할 때만 추가합니다. 날짜 계산은 `Date`·`Intl`로 직접 만듭니다.
- **키보드:** 네이티브 HTML 요소(`<button>`, `<a href>`), `outline: none` 금지, `:focus-visible` 외곽선을 보여 줍니다.
- **접근성:** 모든 기능을 키보드로 쓸 수 있어야 하고, `aria-*`를 올바르게 씁니다. 자동 검사: ESLint(jsx-a11y)와 Playwright + axe.

## 환경 변수

`.env.example`을 `.env.local`로 복사해 채웁니다. 배포할 때는 같은 이름으로 GitHub Secrets에 넣습니다.

| 변수 | 용도 |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase 연결. 없으면 앱이 시작되지 않습니다. |
| `VITE_KAKAO_MAP_KEY` | Kakao 지도·장소 검색. 없으면 지도와 검색만 동작하지 않습니다. |

세 값은 브라우저에 공개되는 값입니다. 데이터는 RLS가 보호합니다.

## 확인 명령

```bash
gh pr checks <번호>                                         # PR의 CI 결과
gh run list --workflow Deploy -L 1                          # 최근 배포: completed / success인지
gh release list -L 1                                        # 방금 버전이 Latest인지
```
