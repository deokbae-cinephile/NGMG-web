# 코드 둘러보기

NGMG-web의 코드를 처음 보는 프론트엔드 개발자를 위한 안내입니다. 코드 파일마다 맨 위에 "이 파일이 하는 일"을 적어 두었고, 줄마다 쉬운 주석을 달았으니 이 문서로 큰 그림을 잡은 뒤 파일을 열어 보세요.

## 1. 한눈에 보기

- **무엇을 만드나요?** 낚시 일정·기록·도감, 통계 등을 관리하는 웹 앱입니다. 두 사람이 함께 사용하며, Supabase를 DB로 씁니다.
- **어떻게 구성하나요?** FSD(Feature-Sliced Design) 구조를 따릅니다. 한 화면에서만 쓰는 코드는 그 화면 슬라이스에 두고, 두 곳 이상에서 쓰게 되면 features·widgets로 올립니다.
- **어디서 돌아요?** GitHub Pages(https://ngmg.kr/)에 배포됩니다. GitHub Actions가 검사한 뒤 배포합니다.
- **쓰는 기술:** Vite · React 19 · TypeScript · Tailwind CSS 4 · Supabase(PostgREST) · TanStack Query · react-hook-form
- **검사 도구:** ESLint(jsx-a11y) · Steiger · Playwright + axe

## 2. 폴더 구조

```
src/
├─ main.tsx               시작점: 앱 그리기, 서비스 워커 등록, 전역 오류 기록
├─ app/                   앱 진입(app.tsx: 주소별 화면 고르기), 첫 화면 로고(splash.tsx), 전역 스타일(styles/)
├─ pages/                 FSD 페이지 레이어(화면별 진입점, react-router 대신 History API)
│  ├─ login/              로그인 폼
│  ├─ map/                지도·장소 목록(/)
│  ├─ place/              장소 상세(/place?id=)
│  ├─ schedule/           달력·일정·기록(/schedule)
│  ├─ stats/              통계(/stats)
│  ├─ dex/                어종·표지·음식 도감(/dex)
│  ├─ gear/               물품(/items)
│  └─ settings/           설정(알림, 테마, 앱 설치, 계정·로그아웃, 앱 정보)
├─ widgets/
│  └─ app-shell/          머리글·메뉴·저장 대기·맨 위로 단추
├─ features/              한 기능의 폼: place-form, record-form, event-form, gear-form
├─ entities/              도메인 모델과 조회·저장: place, record, event, gear, session
└─ shared/                두 곳 이상에서 쓰는 코드
   ├─ api/                Supabase 클라이언트(supabase.ts), 로그인(auth.ts), 사진(photos.ts), 오류 기록(errors.ts)
   ├─ lib/                날짜·공휴일·라우터·저장 대기열·카카오 SDK·테마 등
   ├─ ui/                 공통 UI(모달, 입력 칸, 아이콘, 스켈레톤, 에러 바운더리)
   └─ config/             앱 버전·빌드 날짜, 장소 주소

e2e/                      Playwright 시험, 가짜 서버(fake-server.ts), 데모
public/                   정적 파일(아이콘, manifest, 서비스 워커 sw.js)
scripts/                  빌드 보조(spa-pages.mjs)
supabase/                 DB 마이그레이션, Edge Function(notify, backup)
```

## 3. 데이터 흐름

**읽기(멤버·게스트)**

```
Supabase DB ──PostgREST──> postgrest-js(src/shared/api/supabase.ts) ──> TanStack Query 캐시 ──> 화면
```

- 서버 없이 브라우저가 Supabase에 바로 요청하고, RLS(Row Level Security)가 데이터 접근을 막습니다.
- 여러 기록을 모아 세는 값(통계·도감·평점)과 기록 검색은 DB 함수가 계산합니다(`supabase.read`, `search_records`).
- 로그인은 작은 클라이언트(`auth.ts`)로, 사진 저장소는 서명 주소·올리기·지우기 요청을 직접 보냅니다.

**쓰기(멤버만)**

```
폼 제출 ──> entities/*/api의 저장 함수 ──> Supabase(RLS의 is_member 확인)
기록 저장: 새 사진 올리기 ──> DB 함수 save_record 한 번(한 트랜잭션) ──> 빠진 옛 사진 지우기
```

- `members.role`이 `guest`인 계정은 읽기만 할 수 있고, 화면도 쓰기 단추를 감춥니다(`<Writable>`).

**오프라인 대기열**

```
오프라인·약한 신호에서 저장 ──IndexedDB 대기열(outbox.ts)──> 연결되면 useRecordOutbox가 다시 올림
```

## 4. 화면 구성

- **첫 화면**(`src/app/splash.tsx`): 탭마다 한 번 로고를 보여 준 뒤 로그인 여부에 따라 로그인 화면이나 앱을 엽니다.
- **로그인**(`pages/login`): 이메일과 비밀번호로 로그인합니다. 가입 화면은 없습니다.
- **지도**(`pages/map`): Kakao 지도와 장소 목록. 분류 필터, 이름·주소 찾기, 위치 지정으로 장소 추가, 고른 핀의 날씨를 보여 줍니다.
- **장소 상세**(`pages/place`): 장소 정보, 잡은 물고기 사진, 그 장소의 기록과 평점.
- **일정 및 기록**(`pages/schedule`): 달력(공휴일 표시), 고른 날의 일정·기록, 다가오는 일정, 기록을 기다리는 지난 일정, 전체 기록 찾기.
- **통계**(`pages/stats`): 조사별 출조 횟수·잡은 물고기·어복 확률·최고 기록, 자주 간 낚시 포인트·맛집.
- **도감**(`pages/dex`): 어종 도감(빅원), 표지 도감, 음식 도감.
- **물품**(`pages/gear`): 두 조사의 장비 목록. 일정의 챙길 물품 체크리스트에서 씁니다.
- **설정**(`pages/settings`): 평점 대기, 알림, 화면 테마, 앱 설치, 계정(로그아웃), 앱 정보.

## 5. 코드 규칙

### TypeScript strict
- `any`·`as` 단언·`@ts-ignore`를 피합니다.
- 외부 입력(API 응답, 폼, URL)은 검사 함수로 확인합니다.

### FSD 구조
- 한 화면에서만 쓰는 코드는 그 화면 슬라이스에 둡니다.
- 두 곳 이상에서 쓰게 되면 `features/`, `widgets/`로 올립니다.

### Supabase
- `supabase-js` 대신 DB 클라이언트(`postgrest-js`)만 씁니다.
- 로그인은 작은 클라이언트로, 저장소는 서명 주소·올리기·요청을 직접 보냅니다.

### 사진
- 올릴 때 긴 변 1600px 원본과 480px 썸네일(`*.thumb.jpg`)을 함께 저장합니다.

### 라이브러리
- 경량화를 위해 필요할 때만 추가합니다.
- 날짜 계산은 `Date`·`Intl`로 직접 만듭니다.

### 접근성 (WCAG 2.2 · KWCAG 2.2)
- 네이티브 HTML 요소(`<button type="button">`, `<a href>`)를 먼저 씁니다.
- 모든 기능은 키보드로 조작할 수 있어야 합니다.
- `outline: none` 단독 금지, `:focus-visible` 외곽선을 보여 줍니다.
- 텍스트 대비 4.5:1 이상(큰 글자 3:1).
- `aria-*`를 올바르게 씁니다.

### 키보드 조작
- 모든 기능을 키보드로 쓸 수 있어야 합니다.
- 네이티브 HTML 요소(`<button>`, `<a href>`)를 사용합니다.
- `outline: none` 단독 금지, `:focus-visible` 외곽선을 보여 줍니다.
- 입력칸마다 레이블(placeholder만으로 대체 금지), 오류는 `aria-invalid`와 `aria-describedby`로 연결합니다.

## 6. 테스트

- Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사하고, 요소는 `getByRole`로 찾습니다.
- 단위 테스트는 Vitest(`src/**/*.test.ts(x)`), 화면 흐름은 Playwright E2E(`e2e/*.spec.ts`), 접근성은 axe로 검사합니다.
- E2E는 휴대폰·태블릿·PC 크기의 크로미움과 아이폰(WebKit)에서 돌고, Supabase와 Kakao SDK는 가짜 서버(`e2e/fake-server.ts`)가 대신합니다.
- 버그를 고치면 고치기 전에 실패하는 테스트를 함께 넣습니다.

## 7. 배포

GitHub Pages(https://ngmg.kr/)에 배포합니다. `main`에 병합되고 CI가 성공하면 GitHub Actions가 배포합니다.

```bash
# PR 전에 모든 검사 돌리기
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

DB 마이그레이션(`supabase/migrations`)을 더했다면 앱을 병합하기 전에 `supabase db push --remote`로 운영 DB에 먼저 적용합니다. 버전과 릴리스 절차는 [개발 가이드](development.md#버전과-릴리스)를 따릅니다.

## 8. 환경 변수

`.env.example`을 `.env.local`로 복사해 채웁니다.

| 변수 | 용도 |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase 연결. 없으면 앱이 시작되지 않습니다. |
| `VITE_KAKAO_MAP_KEY` | Kakao 지도·장소 검색. 없으면 지도와 검색만 동작하지 않습니다. |
