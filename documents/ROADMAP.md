# ROADMAP.md — 프로젝트 로드맵 및 WBS

프로젝트의 중·장기 마일스톤, 페이즈(Phase)별 목표, 기능 단위 작업 분해 구조(WBS) 및 진행 현황을 관리하는 문서입니다.

- **기준 일자:** 2026-12-09
- **현재 단계:** Phase 3 — 아키텍처 개선 및 신규 기능 개발 (진행 중)
- **전체 진행률:** `[████████░░] 78%` (코드 품질·테스트 커버리지 확대 완료, 아키텍처 개선 진행 중)

---

## 1. 마일스톤 요약 (Milestones)

| Phase | 목표 (Milestone) | 목표 일정 | 상태 | 핵심 산출물 |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | 긴급 수정 및 저장소 위생 | 2026.12 W2 ~ W3 | `완료` | 도감 코드 복구, 중복 이미지 제거, 브랜치·stash 정리 |
| **Phase 2** | 코드 품질 및 테스트 커버리지 확대 | 2026.12 W4 ~ 2027.01 W2 | `완료` | `any` 타입 제거, 단위 테스트 2배 확대, E2E 스펙 분할 |
| **Phase 3** | 아키텍처 개선 및 신규 기능 개발 | 2027.01 W3 ~ | `예정` | entities 슬라이스 분리, 에러 바운더리 세분화, 출조 장소 생성 |

---

## 2. 작업 분해 구조 (WBS)

> **상태 표기 기준:** `TODO` (대기) · `IN_PROGRESS` (진행 중) · `REVIEW` (검토 중) · `DONE` (완료) · `BLOCKED` (보류)

### Phase 1. 긴급 수정 및 저장소 위생
| WBS ID | 대분류 (Epic) | 작업 항목 (Task) | 담당 | 공수(MD) | 상태 | 비고 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1.1** | 버그 수정 | 도감 화면 복구: 어종·음식 도감 코드 재구현 및 표지 확대 기능 재구현 | @dev | 2.0 | `DONE` | origin/main의 238줄 버전과 동일, 표지 확대 기능은 의도적으로 제거된 상태 유지 |
| **1.2** | 저장소 위생 | 루트 중복 이미지 제거 (`2026-11.jpg`, 851KB) | @dev | 0.5 | `DONE` | PR #115로 병합 완료 |
| **1.3** | 저장소 위생 | 로컬 `main` 최신화 및 stale 브랜치 13개 정리 | @dev | 0.5 | `DONE` | origin/main 기준 갱신, 원격 브랜치 8개 삭제 |
| **1.4** | 저장소 위생 | 미해결 stash 정리 (`vitest 추가 및 다크 테마 스크린샷`) | @dev | 0.5 | `DONE` | stash 없음 (이미 비어 있음) |
| **1.5** | 문서화 | 미추적 기획안 커밋 (`documents/outbound-place-creation.md`) | @dev | 0.5 | `DONE` | PR #115로 병합 완료, Phase 3에서 구현 예정 |

### Phase 2. 코드 품질 및 테스트 커버리지 확대
| WBS ID | 대분류 (Epic) | 작업 항목 (Task) | 담당 | 공수(MD) | 상태 | 비고 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **2.1** | 코드 품질 | `kakao.ts`의 `any[]` 타입 제거 (카카오 SDK 콜백 2곳) | @dev | 1.0 | `DONE` | SDK 콜백 2곳을 `unknown` + 타입 가드로 대체. 전역 `Kakao` 타입도 구체적 인터페이스(`KakaoMapInstance`·`KakaoLatLng`·`KakaoMarkerClusterer`·`KakaoCustomOverlay` 등)로 정의하고 eslint-disable 제거 |
| **2.2** | 테스트 커버리지 | 단위 테스트 확대: 페이지·위젯·피처 로직 (현재 7개 파일, 90건) | @dev | 3.0 | `DONE` | `pages/stats/model.ts`(withThisYear), `pages/map/model/pins.ts`(pinOffsets·clusterStyle), `pages/dex/model.ts`(toMenuEntry) 테스트 추가. 기존 entities·shared 레이어에 이어 페이지 레이어 커버리지 확대 |
| **2.3** | 테스트 커버리지 | E2E 스펙 분할: `map.spec.ts` (789줄) 기능별 분리 | @dev | 1.5 | `DONE` | 7개 파일로 분할: `place.spec.ts`(9), `map-search.spec.ts`(3), `map-filter.spec.ts`(2), `map-tools.spec.ts`(4), `map-pins.spec.ts`(4), `map-weather.spec.ts`(5), `map-view.spec.ts`(8). 총 35개 테스트, 105건 실행(3뷰포트) |
| **2.4** | 코드 품질 | ESLint에 타입 인식 규칙 추가 (`no-unsafe-*` 계열) | @dev | 1.0 | `DONE` | `no-unsafe-{assignment,call,member-access,return,argument,declaration-merging}` 6개 규칙 추가 후 남은 위반을 모두 수정하고 `error`로 승격(PR #121). API 응답·DB 결과 타입 단언, `vite-env.d.ts` 환경 변수 선언, 가짜 서버·테스트 설정의 `any` 제거 |
| **2.5** | 테스트 커버리지 | CI에 단위 테스트 실행 추가 (`pnpm test`) | @dev | 0.5 | `DONE` | ci.yml에 `pnpm run test` 단계 추가 (typecheck 다음, e2e 이전). 7개 파일, 90개 테스트 통과 확인 |

### Phase 3. 아키텍처 개선 및 신규 기능 개발
| WBS ID | 대분류 (Epic) | 작업 항목 (Task) | 담당 | 공수(MD) | 상태 | 비고 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **3.1** | 아키텍처 | `entities/record` 슬라이스 분리: `api/`(save·pending·queries·collections·photos) 재배치 | @dev | 2.0 | `DONE` | record 도메인 타입 7개를 entity 슬라이스로 이동, import 경로 통일 (PR #124) |
| **3.2** | 아키텍처 | 에러 바운더리 세분화: 전역 1개 → 페이지별 바운더리로 오류 격리 | @dev | 1.5 | `DONE` | 주소마다 새 바운더리가 생겨 한 화면의 오류가 앱 전체로 퍼지지 않음. `ErrorBoundary` 단위 테스트 4개 추가 (PR #126) |
| **3.3** | 기능 개발 | 출조 장소 생성: 지도 핀으로 위치 지정, 카카오 미등록 낚시터 등록 | @dev | 3.0 | `TODO` | `documents/outbound-place-creation.md` 기획안 참조 |
| **3.4** | 기능 개발 | 라우터 개선: 스크롤 복원, 진입 애니메이션 | @dev | 1.0 | `DONE` | History API 직접 구현 유지, 부가 UX 개선 (PR #129) |

---

## 3. 향후 백로그 (Backlog / Out of Scope)

현재 마일스톤 범위에는 포함되지 않으나 추후 우선순위에 따라 편입할 후보 기능입니다.

- [ ] 다국어(i18n) 지원 및 로컬라이제이션 (현재 한국어 고정)
- [ ] PWA 오프라인 캐싱 고도화 (Service Worker 전략 개선)
- [ ] 관리자 전용 통계 리포트 내보내기 (CSV/PDF)
- [ ] 사진 업로드 파이프라인 최적화 (원본 1600px → 썸네일 480px 생성 로직 개선)
- [ ] 알림 Edge Function(`notify`) 재시도 정책 도입 (실패 시 지수 백오프)

---

## 4. 변경 이력 (Roadmap History)

| 날짜 | 변경 내용 | 사유 |
| :--- | :--- | :--- |
| 2026-12-08 | 초안 작성 (Phase 1 ~ Phase 3 정의) | 코드 분석 보고서 반영: 도감 화면 훼손, Git 위생, 테스트 커버리지, 아키텍처 문제점 도출 |
| 2026-12-08 | Phase 1 전체 완료 표시 (작업 1.1~1.5 `DONE`) | PR #115 병합, 로컬 main 갱신, stale 브랜치 8개 삭제, PR #114 닫힘 (표지 확대 기능 불필요) |
| 2026-12-09 | Phase 2 진행 상태 반영: 마일스톤 `예정`→`진행 중`, 작업 2.1·2.2를 `IN_PROGRESS`로 갱신 | PR #117 병합(카카오 SDK 콜백 2곳 `unknown`+타입 가드, 단위 테스트 6건 추가) 확인. 전역 `Kakao = any` 타입과 페이지·위젯·피처 테스트는 미완, 2.3~2.5는 미착수 |
| 2026-12-09 | Phase 2 작업 2.1·2.2 완료: `Kakao` 타입 구체화(eslint-disable 제거), 페이지 레이어 테스트 3개 파일 추가(90건) | kakao.ts의 `any` 제거 및 stats·map·dex 모델 테스트 작성. 2.3~2.5는 여전히 미착수 |
| 2026-12-09 | Phase 2 작업 2.3~2.5 시작: E2E 스펙 7개 파일로 분할(35개 테스트), ESLint 타입 인식 규칙 6개 추가(`warn`), CI에 단위 테스트 단계 추가 | map.spec.ts(789줄)를 place·search·filter·tools·pins·weather·view 7개 파일로 분리. no-unsafe-* 계열 규칙 추가(기존 위반 65건으로 임시 warn). ci.yml에 `pnpm run test` 단계 추가 |
| 2026-12-09 | Phase 2 작업 2.3~2.5 완료: E2E 스펙 분할·타입 인식 규칙·CI 단위 테스트 추가 (`DONE` 표시) | PR #119 병합. CI 환경 변수 설정 추가로 단위 테스트 통과 확인 |
| 2026-12-09 | Phase 2 작업 2.4 후속 마감: 남은 no-unsafe-* 위반 모두 수정하고 규칙을 `error`로 승격 | PR #121 병합. API 응답·DB 결과 타입 단언 추가, `vite-env.d.ts`로 환경 변수 선언, 가짜 서버·테스트 설정의 `any`를 `unknown`+단언으로 대체. 버전 2.7.5 |
| 2026-12-09 | Phase 2 전체 완료 표시: 마일스톤 상태 `진행 중`→`완료`, 현재 단계·진행률 문구 갱신 | 작업 2.1~2.5 모두 완료(PR #121, #122 병합). 다음 단계는 Phase 3 |
| 2026-12-10 | Phase 3 작업 3.1 완료: `entities/record` 슬라이스 분리 (`DONE` 표시) | record 도메인 타입 7개를 entity 슬라이스로 이동, import 경로 통일 (PR #124 병합). 다음 작업은 3.2 에러 바운더리 세분화 |
| 2026-12-10 | Phase 3 작업 3.2 완료: 에러 바운더리 세분화 (`DONE` 표시) | 전역 1개의 `ErrorBoundary`를 주소별 바운더리로 분리해 한 화면의 오류가 앱 전체로 퍼지지 않고 그 화면 안에서만 안내. `ErrorBoundary` 단위 테스트 4개 추가 (PR #126 병합) |
| 2026-12-11 | Phase 3 작업 3.4 완료: 라우터 개선 — 스크롤 복원, 진입 애니메이션 (`DONE` 표시) | URL별 스크롤 위치 저장·복원과 화면 진입 fade-in 애니메이션 추가 (PR #129 병합). 버전 2.8.0 |
