<!--
  GitHub Release Notes Template (meoreoseo)

  작성 규칙:
  1. 아이콘 및 이모지(유니코드 그림문자 포함)를 절대 사용하지 않습니다.
  2. 해당 릴리즈에 변경 사항이 없는 섹션은 비워 두지 않고 생략합니다.
  3. 사용자에게 중요한 변화는 상단 요약 표와 본문 섹션에 간결하게 정리하고,
     DB 마이그레이션·권한·PR 번호 등 기술 세부 사항은 하단 <details> 블록에 모읍니다.
  4. 작성 완료 후 docs/releases/v{VERSION}.md 로 저장하고 GitHub Release 본문으로 사용합니다.
-->

# 멀어서 v{VERSION} — {CODENAME}

**Release** `v{VERSION}` &nbsp;|&nbsp; **Date** {YYYY-MM-DD} &nbsp;|&nbsp; **Compare** [`v{PREV_VERSION}...v{VERSION}`](https://github.com/TEAM-COPLE/meoreoseo/compare/v{PREV_VERSION}...v{VERSION})

> {이번 릴리즈의 핵심 변화를 한두 문장으로 명확하게 요약합니다.}

---

## 요약

| 영역 | 주요 내용 |
| :--- | :--- |
| **새로운 기능** | {핵심 신규 기능 1줄 요약} |
| **개선 및 변경** | {핵심 개선 사항 1줄 요약} |
| **버그 수정** | {핵심 버그 수정 1줄 요약} |
| **플랫폼 · 보안** | {권한, 보안, 라이브러리 패치 등 1줄 요약} |

---

## 새로운 기능

### {기능 이름}

{기능의 목적과 사용자 흐름을 1~2문장으로 소개합니다.}

- **{세부 항목}**: {구체적인 동작과 변화 설명}
- **{세부 항목}**: {구체적인 동작과 변화 설명}

---

## 개선 및 변경

- **{영역 또는 항목}**: {무엇이 어떻게 개선되었는지 간결하게 작성}

---

## 버그 수정

- **{영역 또는 항목}**: {발생하던 문제와 해결된 동작 작성}

---

## 플랫폼 · 보안 · 의존성

- **{영역 또는 항목}**: {권한 변경, 보안 패치, 라이브러리 업데이트 등 작성}

---

## 설치 및 업데이트 안내

| 플랫폼 | 적용 방법 | 비고 |
| :--- | :--- | :--- |
| **Android (`arm64-v8a`)** | 첨부된 `meoreoseo-v{VERSION}-{CODENAME}.apk` 설치 | {기존 데이터 유지 여부 / OTA 불가 시 APK 재설치 안내} |
| **Web (PWA)** | [meoreoseo.vercel.app](https://meoreoseo.vercel.app) 자동 반영 | 새로고침 시 즉시 적용 |

<details>
<summary><strong>기술 변경 내역 (개발자 참고)</strong></summary>

<br />

- **버전 분류**: `{MAJOR | MINOR | PATCH}` (`v{PREV_VERSION}` → `v{VERSION}`) — {버전 상승 사유}
- **네이티브 · 권한**: {변경 사항 또는 없음}
- **데이터베이스 마이그레이션**: {마이그레이션 파일명 및 요약 또는 없음}
- **관련 PR**: #{PR번호}

</details>

---

**Full Changelog**: https://github.com/TEAM-COPLE/meoreoseo/compare/v{PREV_VERSION}...v{VERSION}
