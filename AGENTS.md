# Oxidoc 지침

공통 지침은 전역 설정으로 자동 적용된다. 여기에는 이 프로젝트에만 해당하는 내용만 적는다.

## 프로젝트

- 목적: VS Code 스타일 UI 기반 로컬 Markdown 에디터 및 프로젝트 관리 도구, Windows 우선
- 상태: 공개 중(공개 버전은 Git 태그·GitHub Release 기준). 작업 계획은 `.agent/plan.md`, 세션 인계는 `.agent/handoff.md`로 관리

## 기술 환경

- 언어·런타임: TypeScript 6.0, Node 24.14.0(`.node-version`), Rust 1.94.1(`rust-toolchain.toml`, edition 2024)
- 프레임워크: Tauri 2, React 19.3, Vite 8.3, Monaco 0.57, Zustand 5.1, Mermaid 12.3
- 테스트: Vitest 5.1 + React Testing Library, Rust 테스트
- 따를 가이드: C:/dev-workspace-vscode/agent-kit/guides/desktop-app.md

## 명령어

- 설치: `npm ci`
- 개발 실행: `npm run dev:desktop` (브라우저 UI만 확인: `npm run dev` → http://127.0.0.1:1420)
- 테스트: `npm test`, `npm run test:rust`
- 린트·타입 검사: `npm run lint`, `npm run typecheck`, `npm run lint:rust`
- 전체 검사: `npm run check`
- 빌드: `npm run build:desktop`, 릴리즈 빌드는 `npm run build:release`
- 버전 변경: `npm run version:set -- <버전>` (파일별로 직접 고치지 않는다)

## 먼저 읽을 문서

- `README.md` — 사용자용 기능 소개·설치·화면(스크린샷은 `npm run screenshots`로 갱신)
- `docs/DEVELOPMENT.md` — 개발 환경, 검증 명령, 폴더 구성
- `docs/plan/TECH_STACK.md` — 기술 구성·역할 분담·저장 위치·보안 경계. 앱 기반 구성 변경 시 확인
- `docs/plan/UI.md` — 레이아웃, 기능 동작, 설정·업데이트, 단축키, 제한 값. 화면·기능 변경 시 확인하고 함께 갱신
- `docs/plan/RELEASING.md` — 버전·태그·릴리즈 게시 절차와 브랜치 역할
- `docs/plan/BACKLOG.md` — 예정 작업의 범위·완료 조건·검증 방법

## 폴더별 규칙

- `src-tauri/` — 파일 접근은 Rust 명령에서 등록된 프로젝트 경로와 실제 대상 경로를 검증한다. 프런트엔드에 범용 파일·설정 저장 권한을 주지 않는다.
- `.local/` — 업데이트 서명 키 위치. 열거나 커밋하지 않는다.

## 개발 빌드와 설치 버전

- 개발 빌드는 창 제목 `Oxidoc (dev)`, 회색 작업 표시줄 아이콘, 상태 표시줄 `dev` 배지로 구분한다(`src-tauri/src/dev_build.rs`).
- 단일 실행은 릴리즈 빌드만 적용돼 설치 버전과 개발 빌드를 함께 켤 수 있다. 식별자(`com.oxidoc.desktop`)가 같아 앱 데이터 폴더(`%APPDATA%\com.oxidoc.desktop`의 `settings.json`·`projects.json`·`sessions.json`·`outside.json`·`recovery/`)를 함께 쓴다. 둘을 동시에 켜면 설정·세션은 나중에 저장한 쪽이 남으므로, 설정·세션·복구 동작을 확인할 때는 설치 버전을 닫는다.
- 개발 서버 포트 1420(`strictPort`)은 개발 빌드끼리만 겹친다. 이미 쓰고 있으면 `npm run dev:desktop`이 시작하지 않는다.

## 확정된 결정

- 미리보기 HTML은 허용 목록(`workspace/previewHtml.ts`)만 표시하고 스크립트·스타일·이벤트 속성·폼·임베드·로컬 SVG를 차단하며, 등록 경로 내부 이미지와 상대 문서 링크만 파일 접근을 허용한다 — 보안 경계. 2026-11-17 원시 HTML 전면 차단에서 허용 목록으로 완화(`<details>`·`<kbd>` 등 문서 표현 필요)
- `.html`·`.htm` 파일 미리보기는 예외로 스크립트를 실행한다. 편집기 내용을 Rust 메모리에 토큰으로 두고 `oxidoc-html` 스킴(`src-tauri/src/html_preview.rs`)이 자체 CSP(`default-src 'none'`, 인라인 스크립트·스타일과 `data:`·`blob:`만, `sandbox allow-scripts`)로 내주며, `<iframe sandbox="allow-scripts">`(same-origin 없음)로 표시해 앱 IPC·저장소·파일·네트워크에 닿지 못한다. 앱 CSP는 `frame-src`에 이 스킴만 연다 — 2026-12-01 Markdown 미리보기 스크립트 차단 경계의 HTML 파일 예외로 추가(와이어프레임 HTML 확인 필요). `srcdoc`은 앱 CSP를 물려받아 릴리즈에서 스크립트가 막히므로 쓰지 않는다
- 원격 이미지는 VS Code 미리보기 정책처럼 https만 기본 표시(리퍼러 없이, 설정으로 끄기), http는 차단. CSP `img-src`에 `https:` 포함 — 2026-11-17 전면 차단에서 변경(README 배지 등 표시 필요, 위험은 이미지 요청에 따른 열람 추적이며 `<img>`라 코드 실행 없음)
- 배포 자산은 EXE·EXE 서명·`latest.json` 세 파일만 쓰고 MSI는 만들지 않는다 — 2026-11-10 배포 간소화
- 작업 관리는 Worktree CLI 대신 `.agent/plan.md`·`handoff.md`를 쓴다 — 2026-11-17 전환, 이전 기록은 git 이력에 남음
