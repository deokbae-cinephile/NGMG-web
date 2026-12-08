# 출조 장소 생성 — 기획안

## 1. 배경 및 문제

현재 앱에서 낚시 장소를 추가하려면 다음 경로 중 하나를 거쳐야 합니다.

1. **지도 화면** → '장소 추가' 버튼 → `PlaceForm` 열기
2. **일정 폼** → 장소 선택 → '새 장소 분류'에서 `fishing` 고르기
3. **장소 상세** → '장소 수정' → 이름·주소 등 직접 입력

모든 경로에서 **카카오 주소 검색**이 필요하고, 낚시터는 카카오 지도에 등록되지 않은 경우가 많습니다. 특히 **계절별·수요에 따라 임시로 열리는 낚시터**는 카카오에 아예 없으므로 직접 입력해야 하는데, 위도·경도만으로는 위치를 다시 찾기 어렵습니다.

## 2. 목표

**출조 장소 생성** 기능으로 다음을 해결합니다.

- 카카오에 등록되지 않은 낚시터를 쉽게 추가
- 위도·경도 없이도 '출조 장소'로 등록 가능 (지도 핀으로 위치 지정)
- 기존 장소 추가 흐름과 일관된 UX

## 3. 기능 명세

### 3.1 새 장소 분류 추가

`PlaceKind`에 `'outbound'` (출조장소) 추가.

```typescript
// src/shared/api/types.ts 변경
export type PlaceKind = 'fishing' | 'restaurant' | 'lodging' | 'outbound' | 'etc';
```

- `fishing`: 기존 낚시 기록이 쌓이는 장소 (맛집·숙박과 구분)
- `outbound`: 카카오 검색 없이도 추가 가능한 출조 전용 장소
- 기존 `fishing`은 유지 (기존 데이터 영향 없음)

### 3.2 UI 변경

#### 지도 화면 ('장소 추가' 버튼)

기존: `PlaceForm` → 카카오 검색 필수

변경: '장소 추가' 버튼 클릭 시 **분류 선택 모달**을 먼저 보여줍니다.

```
┌─────────────────────┐
│  장소 추가          │
├─────────────────────┤
│ ○ 낚시 기록 장소    │  ← 기존 fishing, 데이터 쌓임
│ ● 출조 장소         │  ← 기본값, 카카오 검색 생략
│ ○ 맛집             │
│ ○ 숙박             │
│ ○ 기타             │
└─────────────────────┘
```

- `outbound` 선택 시: 카카오 검색 필드 숨김, 이름·위도·경도(지도 핀)·메모만 입력
- 다른 분류 선택 시: 기존 `PlaceForm` 그대로 표시

#### 출조 장소 폼 (`OutboundForm`)

```
┌─────────────────────────────┐
│  이름 *                     │
│  [_________________]        │
│                             │
│  주소                       │
│  [자동 또는 지도에서 지정]   │
│                             │
│  메모                       │
│  [______________________    │
│   _______________________]  │
│                             │
│  [사진] (선택)              │
│                             │
│         [저장]              │
└─────────────────────────────┘
```

- **이름**: 필수 (100자)
- **주소**: 선택 (지도 핀으로 위치 지정 시 자동 조회, 또는 수동 입력)
- **메모**: 선택 (다중 텍스트)
- **사진**: 선택 (기존 장소 사진과 동일하게 1600px/480px 썸네일 저장)
- **위도·경도**: 화면 숨김, 지도 핀으로만 지정 (카카오 검색 없이도 등록 가능)

### 3.3 DB 마이그레이션

```sql
-- supabase/migrations/2026XXXX000000_outbound_place.sql
-- places.kind에 'outbound' 추가

ALTER TABLE public.places
  DROP CONSTRAINT places_kind_check,
  ADD CONSTRAINT places_kind_check
    CHECK (kind IN ('fishing', 'restaurant', 'lodging', 'outbound', 'etc'));
```

기존 `fishing`/`restaurant`/`lodging`/`etc` 데이터 영향 없음.

### 3.4 라우팅 및 탭

- 장소 상세 화면에서 `outbound` 분류는 `fishing`과 동일하게 처리 (사진·기록 표시)
- 지도 화면 필터에 '출조장소' 추가 (기존 `KindFilter` 확장)
- 도감 화면: 출조 장소는 어종 도감에 포함 (기존 `fishing`과 동일)

## 4. 구현 범위

| 항목 | 파일 | 설명 |
|---|---|---|
| 타입 확장 | `src/shared/api/types.ts` | `PlaceKind`에 `'outbound'` 추가 |
| 마이그레이션 | `supabase/migrations/2026XXXX000000_outbound_place.sql` | DB 제약 확장 |
| 라벨·아이콘 | `src/entities/place/ui/kind-badge.tsx` | `'outbound'` 라벨('출조장소')·아이콘 추가 |
| 필터 확장 | `src/entities/place/ui/kind-filter.tsx` | '출조장소' 필터 추가 |
| 폼 컴포넌트 | `src/features/outbound-form/ui/outbound-form.tsx` | 새 파일, 카카오 검색 없이 이름·위치·메모 입력 |
| 지도 화면 수정 | `src/pages/map/ui/map-page.tsx` | '장소 추가' → 분류 선택 모달 → `outbound` 시 `OutboundForm` |
| 일정 폼 수정 | `src/features/event-form/ui/event-form.tsx` | `outbound` 분류 지원 |
| 내보내기 | `src/features/outbound-form/index.ts` | index.ts 내보내기 |

## 5. 제외 항목 (차기 버전)

- 출조 장소 전용 도감 페이지 (현재는 어종 도감에 통합)
- 출조 장소별 통계 (방문 횟수, 평점 등 — 기존 `fishing`과 공유)
- 출조 장소별 길찾기 (기존 `directionsUrl`은 `fishing`/`outbound` 모두 적용 가능)

## 6. 장소별 루어 추천 (중장기)

낚시터마다 효과적인 루어·미끼가 다릅니다. 영정도의 경우 "4cm 흰색 루어" 등 장소별 노하우를 구조화하여 기록·조회합니다.

### 6.1 데이터 모델

`places` 테이블에 `lure_recommendations` (JSONB) 필드 추가. JSONB로 유연하게 관리하되, 스키마는 다음과 같이 정의합니다.

```json
{
  "lures": [
    {
      "id": "uuid",
      "type": "soft_jerkbait",
      "size_cm": 4,
      "color": "white",
      "season": ["spring", "autumn"],
      "notes": "바람이 강할 때 유효"
    }
  ],
  "baits": [
    {
      "id": "uuid",
      "type": "live_shrimp",
      "notes": "여름철 낚시터 개장 기간"
    }
  ]
}
```

- `type`: 루어/미끼 종류 (soft_jerkbait, hard_jerkbait, spinner, live_shrimp 등)
- `size_cm`: 크기 (루어만, 미끼는 생략)
- `color`: 색상 (문자열, 예: "white", "chartreuse")
- `season`: 추천 계절 (배열, 생략 시 연중)
- `notes`: 자유 메모

### 6.2 DB 마이그레이션

```sql
-- supabase/migrations/2026XXXX000000_place_lure_recommendations.sql
-- places 테이블에 lure_recommendations (JSONB) 필드 추가

ALTER TABLE public.places
  ADD COLUMN lure_recommendations jsonb DEFAULT 'null';

-- 인덱스: JSONB 전체는 빠르지만, type 필드만 검색하려면 jsonb_path_ops 인덱스 추가
CREATE INDEX idx_places_lure_type ON public.places USING gin (lure_recommendations jsonb_path_ops);
```

### 6.3 UI 변경

#### 출조 장소 폼 (`OutboundForm`)

기존 메모 입력 필드 아래에 **루어 추천** 섹션을 추가합니다.

```
┌─────────────────────────────┐
│  이름 *                     │
│  [_________________]        │
│                             │
│  주소                       │
│  [자동 또는 지도에서 지정]   │
│                             │
│  메모                       │
│  [______________________    │
│   _______________________]  │
│                             │
│  ── 루어 추천 (선택) ──     │
│  + 루어 추가                │
│  ┌─────────────────────┐   │
│  │ 타입: [soft_jerk… ▼]│   │
│  │ 크기: 4 cm          │   │
│  │ 색: [white ▼]       │   │
│  │ 계절: [spring, …]   │   │
│  │ 메모: [_________]   │   │
│  │       [삭제]        │   │
│  └─────────────────────┘   │
│                             │
│  [사진] (선택)              │
│                             │
│         [저장]              │
└─────────────────────────────┘
```

- **루어 추가**: 새 루어 항목을 폼에 추가하는 버튼
- **타입**: 드롭다운 (soft_jerkbait, hard_jerkbait, spinner, spoon, live_shrimp 등)
- **크기**: 숫자 입력 (cm, 루어만)
- **색상**: 드롭다운 (white, chartreuse, black, gold 등) + 자유 입력
- **계절**: 체크박스 (spring, summer, autumn, winter, all)
- **메모**: 자유 텍스트

#### 장소 상세 화면

기존 기록·사진 표시 아래에 **추천 루어** 섹션을 추가합니다.

```
┌─────────────────────────────┐
│  영정도                     │
│  [사진]                     │
│                             │
│  ── 추천 루어 ──            │
│  🪱 살아있는 새우            │
│     여름철 개장 기간         │
│                             │
│  🎣 소프트 저크베이트        │
│     4cm · 흰색               │
│     봄·가을 · 바람 강할 때   │
│                             │
│  ── 기록 ──                 │
│  ...                        │
└─────────────────────────────┘
```

- 루어는 아이콘 + 이름 + 상세 정보 (크기·색상·계절·메모)로 표시
- 미끼는 아이콘 + 이름 + 메모로 표시

### 6.4 구현 범위

| 항목 | 파일 | 설명 |
|---|---|---|
| 타입 확장 | `src/shared/api/types.ts` | `Place`에 `lure_recommendations: LureRecommendations | null` 추가 |
| 마이그레이션 | `supabase/migrations/2026XXXX000000_place_lure_recommendations.sql` | DB 필드 추가 |
| 라벨·아이콘 | `src/entities/place/ui/kind-badge.tsx` | `'outbound'` 라벨('출조장소')·아이콘 추가 |
| 필터 확장 | `src/entities/place/ui/kind-filter.tsx` | '출조장소' 필터 추가 |
| 폼 컴포넌트 | `src/features/outbound-form/ui/outbound-form.tsx` | 루어 추천 입력 필드 추가 |
| 지도 화면 수정 | `src/pages/map/ui/map-page.tsx` | '장소 추가' → 분류 선택 모달 → `outbound` 시 `OutboundForm` |
| 일정 폼 수정 | `src/features/event-form/ui/event-form.tsx` | `outbound` 분류 지원 |
| 내보내기 | `src/features/outbound-form/index.ts` | index.ts 내보내기 |

## 7. UX 흐름

```
지도 화면
  └─ '장소 추가' 클릭
       ├─ [분류 선택 모달]
       │    ├─ '낚시 기록 장소' → 기존 PlaceForm (카카오 검색 필수)
       │    ├─ '출조 장소'     → OutboundForm (카카오 검색 생략)
       │    ├─ '맛집'          → 기존 PlaceForm (카카오 검색 필수)
       │    ├─ '숙박'          → 기존 PlaceForm (카카오 검색 필수)
       │    └─ '기타'          → 기존 PlaceForm (카카오 검색 필수)
       └─ [출조 장소 폼]
            ├─ 이름 입력 (필수)
            ├─ 지도에서 핀 찍기 (위도·경도 자동 조회)
            ├─ 메모 입력 (선택)
            └─ 사진 올리기 (선택)
```

## 8. 기술적 고려사항

- **카카오 SDK 비활성화**: `outbound` 분류는 `VITE_KAKAO_MAP_KEY`가 없어도 동작
- **오프라인**: 위도·경도는 지도 핀으로만 입력하므로 오프라인에서도 주소 조회 없이 등록 가능 (주소는 나중에 동기화)
- **기존 데이터 마이그레이션**: 기존 `fishing` 장소는 영향 없음. 필요시 `outbound`으로 일괄 변경하는 스크립트 별도 제공 가능
