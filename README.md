<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/images/meoreoseo-white-logo.png" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/images/meoreoseo-black-logo.png" />
    <img src="./assets/images/meoreoseo-black-logo.png" alt="멀어서 로고" width="84" />
  </picture>
</p>

<h1 align="center">멀어서 (meoreoseo)</h1>

<p align="center">
  할 일, 일정, 루틴, 습관, 공부 타이머, 메모를 하나의 흐름으로 연결한 올인원 일상 생산성 앱
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-v1.1.0%20Nuevo-111318?style=for-the-badge" alt="v1.1.0 Nuevo" />
  <img src="https://img.shields.io/badge/Android-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android" />
  <a href="https://meoreoseo.vercel.app">
    <img src="https://img.shields.io/badge/Web%20(PWA)-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Web (PWA)" />
  </a>
</p>

<p align="center">
  <a href="https://meoreoseo.vercel.app">웹 앱 바로가기</a> ·
  <a href="#주요-기능">주요 기능</a> ·
  <a href="#홈-화면-위젯">홈 화면 위젯</a> ·
  <a href="#이용-방법">이용 방법</a> ·
  <a href="./README.dev.md">개발자 가이드</a>
</p>

<p align="center">
  <img src="./docs/images/pc-today.png" alt="멀어서 PC 웹 오늘 대시보드" width="100%" />
</p>

---

## 개요

여러 생산성 앱을 오가며 하루를 관리하는 피로를 줄이기 위해 설계했습니다.  
모노톤 **기본 테마**와 반투명 **글래스모피즘 테마**를 다크·라이트 모드로 자유롭게 선택해, 오늘의 계획부터 집중·기록·회고까지 한곳에서 처리할 수 있습니다.

- **로컬 우선, 로그인 없이 바로 시작** — 앱을 열자마자 기기에 데이터를 저장하며 모든 핵심 기능을 즉시 사용할 수 있습니다.
- **선택적 클라우드 동기화** — Google 또는 Kakao 계정으로 로그인하면 기기에 쌓아둔 데이터를 자동으로 병합하고 휴대폰과 웹을 실시간으로 동기화합니다.
- **PC 웹 & 모바일 최적화 UI** — PC 웹에서는 접고 펼 수 있는 영구 사이드바, 2단 분할 워크스페이스, 커스텀 그리드 대시보드, 전역 커맨드 팔레트(`⌘K`)를 제공하고, 모바일에서는 홈 화면 위젯(30종)과 스마트 로컬 알림을 제공합니다.

---

## 주요 기능

### 1. 오늘 대시보드 & 커스텀 그리드
- **한눈에 보는 하루 요약**: 할 일, 날씨, 일정, 하루 루틴, 공부 타이머, 습관을 한 화면에 모아 바로 체크하고 실행합니다.
- **대한민국 지역별 날씨**: 위치 권한 없이 원하는 지역을 직접 검색해 현재 기온, 체감 온도, 강수 확률, 시간별 예보(PC 마우스 드래그·휠 지원), 내일·모레 예보를 확인합니다.
- **커스텀 배치 편집**:
  - **PC 웹**: 6열 × 4행 그리드에서 마우스 드래그 또는 `+/-` 버튼으로 각 블럭의 순서·가로(2~6칸)·세로(1~4행)·표시 여부를 자유롭게 커스터마이징합니다.
  - **모바일**: 블럭을 끌어 순서를 바꾸거나 숨기고 접어 나만의 첫 화면을 구성합니다.

| PC 웹 (그리드 편집 모드) | Android 모바일 (오늘 대시보드) |
| :---: | :---: |
| <img src="./docs/images/pc-today-edit.png" alt="PC 웹 오늘 화면 그리드 편집" width="560" /> | <img src="./docs/images/mobile-today.jpg" alt="Android 모바일 오늘 대시보드" width="230" /> |

---

### 2. 할 일 · 일정 · 하루 루틴 · 습관
- **할 일**: 예정·진행 중·완료 단계 구분, 중요도(보통·중요·매우 중요), 마감일·기간, 반복 주기(매일·평일·매주·매월·매년), 커스텀 RGB 색상 태그, 실시간 검색 및 다중 선택 삭제를 지원합니다. PC 웹에서는 좌측 상시 필터 패널 + 우측 목록의 2단 워크스페이스로 동작합니다.
- **일정**: 월간 달력(일정·할 일 색상 도트 표시), 시간대 설정, 개별 색상·태그, 반복 일정 및 종료일 관리, **Google Calendar 양방향 연동**을 지원합니다. PC 웹에서는 좌측 고정 달력 + 우측 날짜별 상세 일정의 2단 분할 뷰를 제공합니다.
- **하루 루틴**: 기상·아침 브리핑·운동 등 시간대별 일과를 정리하고 요일별 반복과 즉시 완료 체크를 지원합니다.
- **습관**: 매일 실천할 습관을 체크하고 연속 달성 기록(스트릭)을 시각적으로 추적합니다.

---

### 3. 공부 타이머 · 과목 릴레이 · 대학교 시간표
- **과목별 집중 타이머 & 뽀모도로**: 10색 팔레트 과목 관리(시간표 미등록 과목 1탭 바로 추가 지원), 일일 목표 달성률 진행바, 뽀모도로 집중·휴식 사이클(25/5 · 50/10 · 15/3 · 직접 설정)을 제공합니다.
- **과목 릴레이 시스템**: 현재 과목 → 쉬는 시간 → 다음 과목 순서와 각 구간 시간을 사용자가 자유롭게 코스로 커스터마이징해 저장하고, 구간 종료 시 공부 기록 자동 저장 후 다음 단계로 이어집니다.
- **대학교 시간표 & 학점 평점 계산기 (모바일 & PC 웹)**: 학기별 시간표 관리, **AI 프롬프트 기반 JSON 일괄 가져오기(앱 10색 팔레트 근접 색 자동 매핑)**, 과목 직접 추가, 12시간/24시간 전환, 과목 선택(멀티) 삭제, 시간표 연동 타이머 바로 시작, **학기별 학점 평점 계산기(4.5 / 4.3 만점 · 전체/전공 평점 · 누적 취득 학점)** 및 모바일 강의 알림을 제공합니다.
- **3D 비행기 모드**: 3D 지구본 위에서 출발·도착 공항을 선택하고 실제 비행 경로와 기내 앰비언트 오디오·여권 스탬프와 함께 집중합니다.
- **3D 우주선 탐사 모드**: 실시간 자전하는 3D 태양계(태양·8개 행성·달·토성/천왕성 고리) 위를 호만 전이 궤도로 비행하며 공부 시간을 채웁니다.
- **기록 · 스터디 그룹 · 랭킹**: 일/주/월 공부 그래프, 친구와 함께하는 스터디 그룹 실시간 현황, 전체 랭킹을 지원합니다.

| 공부 타이머 & 뽀모도로 (PC 웹) | 공부 타이머 (Android 모바일) |
| :---: | :---: |
| <img src="./docs/images/pc-study-timer.png" alt="PC 웹 공부 타이머" width="560" /> | <img src="./docs/images/mobile-study-timer.jpg" alt="Android 모바일 공부 타이머" width="230" /> |

| 3D 비행기 모드 (PC 웹) | 3D 비행기 모드 (Android 모바일) |
| :---: | :---: |
| <img src="./docs/images/pc-study-flight.png" alt="PC 웹 3D 비행기 모드" width="560" /> | <img src="./docs/images/mobile-study-flight.jpg" alt="Android 모바일 3D 비행기 모드" width="230" /> |

| 3D 우주선 탐사 모드 (PC 웹) | 3D 우주선 탐사 모드 (Android 모바일) |
| :---: | :---: |
| <img src="./docs/images/pc-study-space.png" alt="PC 웹 3D 우주선 탐사 모드" width="560" /> | <img src="./docs/images/mobile-study-space.jpg" alt="Android 모바일 3D 우주선 탐사 모드" width="230" /> |

---

### 4. 리치 텍스트 메모 & 주간·월간 리포트
- **리치 텍스트 메모**: 체크리스트, 글자색(8색), 형광펜(6색), 텍스트 스타일(`Aa`: 본문·제목 1·2·인용구), 글자 크기(13~28px), 실행 취소/다시 실행, 볼드·기울임·밑줄·취소선, 번호·글머리 목록, 문단 정렬(좌·가운데·우), 들여쓰기/내어쓰기, 텍스트 상자, 자동 URL/하이퍼링크 인식, 상단 고정, 실시간 자동 저장 및 전문 검색을 지원합니다. PC 웹에서는 좌측 메모 목록 + 우측 고정 미리보기의 2단 분할 화면을 제공합니다.
- **주간·월간 통합 리포트**: 할 일 완료율, 공부 시간, 습관 달성률, 루틴 실행률을 한눈에 회고할 수 있는 통합 리포트를 제공합니다.
- **맞춤 설정**: 다크·라이트·기기 설정, 기본/글래스모피즘 디자인, 프로필 아이콘 16종 선택, 하단/사이드바 탭 표시 커스터마이징, 전체 데이터 JSON 백업을 지원합니다.

---

## 홈 화면 위젯

앱을 열지 않고 홈 화면에서 바로 확인하고 완료 체크할 수 있는 **총 30종(15종 × 다크·라이트)**의 위젯을 제공합니다.  
모든 위젯은 **다크 타입**과 **라이트 타입**으로 분리되어 있어 위젯 추가 목록에서 배경화면과 취향에 맞는 스타일을 직접 골라 배치할 수 있습니다.

| 위젯 | 지원 크기 | 테마 타입 | 주요 동작 |
| :--- | :--- | :--- | :--- |
| **오늘 통합** | 4×1 · 4×2 · 4×4 | 다크 · 라이트 | 루틴·할 일·일정·공부·습관 통합 요약 및 빠른 실행 |
| **하루 루틴** | 4×1 · 4×2 | 다크 · 라이트 | 시간순 루틴 확인 및 위젯 내 즉시 완료 체크 |
| **할 일** | 4×1 · 4×2 | 다크 · 라이트 | 남은 할 일·마감 항목 확인 및 즉시 완료 체크 |
| **일정** | 4×1 · 4×2 | 다크 · 라이트 | 오늘 일정 시간순 확인 및 빠른 일정 추가 |
| **공부 타이머** | 4×1 · 4×2 | 다크 · 라이트 | 오늘 공부 시간·목표 달성률·연속 기록 확인 및 타이머 실행 |
| **습관** | 4×1 · 4×2 | 다크 · 라이트 | 오늘 습관·스트릭 확인 및 즉시 체크 |
| **메모** | 4×1 · 4×2 | 다크 · 라이트 | 고정 메모·최근 메모 확인 및 새 메모 바로 작성 |

---

## 스마트 로컬 알림 (Android)

외부 푸시 서버 없이 기기 내 스케줄링으로 가볍고 정확하게 동작합니다.

- **아침 브리핑 (오전 7:00)** — 선택 지역의 최저·최고 기온, 강수 확률, 우산 안내, 오늘 할 일 수 및 첫 일정 요약
- **하루 루틴 알림** — 각 루틴에 설정한 시각과 요일에 맞춰 자동 알림
- **할 일 마감 알림 (오전 9:00)** — 마감 당일 미완료 항목 리마인드
- **일정 알림** — 시간 지정 일정은 시작 10분 전, 종일 일정은 당일 오전 9:00 안내
- **습관 리마인드 (오후 9:00)** — 당일 미완료 습관이 남아 있을 때만 알림 발송
- **대학교 시간표 강의 알림** — 매일 지정 시각에 오늘의 강의를 한 번에 요약하고, 다음 강의 시작 전(10분~3시간 전) 과목명·강의실을 미리 안내

---

## 프라이버시 및 보안

- **로컬 우선 저장** — 계정을 연결하지 않으면 데이터가 외부 서버로 전송되지 않습니다.
- **최소 권한 원칙** — 날씨 조회 시 위치 권한을 요구하지 않으며 사용자가 직접 지역을 검색해 선택합니다.
- **토큰 암호화 및 접근 제어** — 인증 토큰은 Android Keystore(`expo-secure-store`)로 암호화 보관되며, 클라우드 데이터는 Supabase Row Level Security(RLS)로 본인만 접근할 수 있습니다.
- **안전한 콘텐츠 처리** — 리치 텍스트 메모는 `DOMPurify` 기반 새니타이징을 거쳐 XSS를 차단합니다.

---

## 이용 방법

### <img src="https://cdn.simpleicons.org/googlechrome/4285F4" width="18" height="18" alt="Web" /> 웹 / PWA

[https://meoreoseo.vercel.app](https://meoreoseo.vercel.app)에서 별도 설치 없이 바로 사용할 수 있습니다.  
브라우저의 **홈 화면에 추가** 또는 **앱 설치** 기능을 이용하면 독립 앱처럼 실행됩니다.

- **Android Chrome**: 브라우저 메뉴 > 홈 화면에 추가 / 앱 설치
- **PC Chrome / Edge**: 주소창 오른쪽 설치 버튼 클릭

### <img src="https://cdn.simpleicons.org/android/3DDC84" width="18" height="18" alt="Android" /> Android 앱

홈 화면 위젯(30종), 로컬 알림, 진동 피드백 기능을 모두 사용하려면 [GitHub Releases](https://github.com/TEAM-COPLE/meoreoseo/releases/latest)에서 최신 Android 앱(`arm64-v8a` APK)을 설치해 주세요.

- **최소 지원 버전**: Android 7.0 (API 24) 이상 · 64비트(`arm64-v8a`) 기기
- **업데이트**: 설정의 **최신 버전 확인**으로 EAS Update를 즉시 적용하며, 네이티브 변경이 포함된 상위 버전은 최신 GitHub Releases 페이지로 안내합니다.

---

## 기술 스택

| 구분 | 기술 |
| :--- | :--- |
| **Core** | Expo SDK 58, React Native 0.88, React 19, TypeScript |
| **Navigation** | Expo Router |
| **State & Data** | TanStack Query, AsyncStorage, Supabase (Auth, Postgres, Edge Functions) |
| **Graphics & UI** | Lucide Icons, WebGL 3D (비행기·우주선 모드), CSS Grid & Glassmorphism |
| **Native & Deploy** | Expo Widgets, Expo Notifications, Expo Updates, Vercel (Web / PWA) |

---

## 개발자 문서 및 라이선스

- 로컬 개발 환경 구성, 환경 변수, Google/Kakao OAuth 설정, Android APK 빌드 및 EAS Update 배포는 [README.dev.md](./README.dev.md)를 참고하세요.
- 이 프로젝트는 [MIT License](./LICENSE)를 따릅니다.
