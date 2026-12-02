# Sunsama 기능 따라잡기 명세 (개인용 포크)

작성: Hermes, 2026-12-02. 근거 자료는 레포 밖 `/Users/hy/Projects/sunsama-re/`에 있다.
- `shots/*.png`: Sunsama 실제 화면 (체험 계정, 데이터 거의 없음)
- `snaps/*.txt`: 화면별 접근성 트리
- `net/*.json`: 화면별 실제 GraphQL 요청/응답 일부
- `ops.txt`: Sunsama 웹 번들에서 뽑은 GraphQL 조회 108개, 변경 193개 이름
- `datamodel-fragments.md`: Task, Stream(=채널), Objective, DailyWrap, Break, BacklogFolder 등의 필드 목록

목표: Sunsama 코드나 자산을 가져오지 않고 **동작과 흐름**을 open-sunsama 위에 재구현한다. 문구는 한국어 UI로 써도 되고, 영어 UI를 유지해도 된다(기존 앱 i18n 방식을 따른다). 한 명만 쓰는 개인용이라 팀/공유/Slack 게시 기능은 뺀다.

## 이미 있는 것 (건드리지 말고 재사용)
칸반 보드(날짜별 열), 타임블록 드래그/리사이즈, 포커스 모드 + 타이머, actualMins, 미완료 자동 이월(rollover), 서브태스크, 반복(task-series), 아이디어 보드, 백로그 정리 모달, 아카이브(컨텍스트 메뉴), Google/Outlook/iCloud/CalDAV 일정 연동, Todoist 가져오기, MCP 서버, PWA.

## 마일스톤 (순서대로, 마일스톤마다 커밋 + 보고)

### M1. 데이터 모델 (Drizzle 마이그레이션 + API + types + api-client)
- `channels`: id, userId, name, color, category(nullable, 그룹명), position, archived. 기본 채널 `#일반` 자동 생성.
- `tasks` 추가: `channelId`, `dueDate`(date), `snoozeUntil`(date), `archivedAt`(이미 있으면 재사용), `backlogFolderId`, `timeHorizon`(enum: none/this_week/next_week/this_month/next_month/someday), `objectiveId`.
- `backlog_folders`: id, userId, name, position.
- `objectives`: id, userId, text, periodStart(date, 주 시작일), periodInterval('week'), timeEstimateMins, completedAt, position, channelId(nullable), notes.
- `daily_wraps`: id, userId, date(unique per user), notes(markdown), emoji, highlights(jsonb: [{taskId?, title, note}]), plannedMins, actualMins, createdAt, updatedAt.
- `daily_plans`: id, userId, date(unique), text(markdown, "Daily plan" 공유문), completedAt(플래닝 의식 완료 시각).
- `weekly_reviews`: id, userId, weekStart(unique), planNotes, reviewNotes.
- `focus_sessions`(브레이크/포모도로): id, userId, taskId, kind(focus|break), startedAt, endedAt, targetMins, status.
- `users.preferences`에 추가: `workloadThresholdMins`(기본 480), `workingHours`(요일별 start/end), `weekStartsOn`, `planningAutoRollover`(bool), `autoArchiveAfterDays`(기본 30), `pomodoro {focusMins:25, breakMins:5}`, `dailyPlanningTime`, `shutdownTime`.
- REST 라우트는 기존 패턴(`apps/api/src/routes/*.ts`, zod validation, scopes)을 따른다. MCP 도구는 이번 범위가 아니다.

### M2. 채널 (Sunsama: Stream)
- 태스크 카드/모달에 `#채널` 칩, 입력 중 `#`로 채널 선택(자동완성), 새 채널 즉석 생성.
- 채널 색이 카드 왼쪽 띠와 캘린더 블록 색에 반영.
- 상단 Filter: 채널별 필터(여러 개 선택).
- 설정 > 채널: 추가/이름/색/카테고리/정렬/보관.
- 캘린더별 기본 채널(그 캘린더에서 가져온 일정 → 해당 채널).

### M3. 데일리 플래닝 의식 (`/app/plan/:date`)
Sunsama 수동 플래닝 단계 문구(근거: 번들 문자열):
1. "What do you want to get done {day}?" / "Add tasks you want to work on {day}." — 오늘 열의 태스크 + 어제 미완료 + 백로그를 오른쪽 패널에서 끌어오기, 캘린더 일정 미리 보기.
2. "How much time do you plan to spend on that?" — 각 태스크 예상 시간 입력(15/30/45/60/90… 빠른 선택). 상단에 총 계획 시간 vs 가용 시간(근무시간 − 일정) **워크로드 바**, 임계치 초과 시 경고.
3. "What can wait?" / "Bump back tasks that aren't essential…" — 초과 시 내일/다음 주/백로그로 미루기 원클릭.
4. "Finalize your plan for {day}" / "Arrange your tasks in the order that you want to work on them." — 순서 정렬 + 캘린더 빈 시간에 타임박스(자동 채우기 버튼: 순서대로 빈칸 배치).
5. "Daily plan" / "Document and share your plan…" — 채널별로 묶인 텍스트 요약 자동 생성, 복사 버튼, `daily_plans`에 저장.
- 사이드바 "DAILY RITUALS > Plan" 진입점, 오늘 플래닝 안 했으면 아침 첫 진입 시 배너.

### M4. 데일리 셧다운 (`/app/shutdown/:date`)
- "Daily shutdown" / "Reflect on how today went…".
- 1단계 "Today in review": 오늘 총 작업 시간 바(6h, 8h 눈금) + "Worked on" 목록(태스크별 실제 시간, 클릭해 수정, 예상 대비 표시).
- 2단계 미완료 처리: 남은 태스크마다 내일로 / 다음 주 / 백로그 / 아카이브 버튼(기본 내일).
- 3단계 회고: 노트(마크다운), 하루 이모지, 하이라이트(완료 태스크 중 골라 표시).
- `daily_wraps` 저장, 지난 셧다운 날짜별 열람(`/app/shutdown` 목록).
- 사이드바 "DAILY RITUALS > Shutdown", 설정된 shutdownTime 이후 배너/알림.

### M5. 주간 의식
- 주간 플래닝 (`/app/week/plan`): "Weekly objectives" / "Set your objectives for the week." — 목표 추가(텍스트, 예상 시간, 채널), "WHAT REMAINS THIS WEEK: Nm left on objectives", 목표에 태스크 연결(드래그 또는 선택), 다음 단계 "Weekly plan" 노트.
- 주간 회고 (`/app/week/review`): "Weekly review" → "What got done"(이번 주 완료 태스크, 목표별 묶음, 총 시간), 목표 완료/미완료 체크, 미완료 목표 다음 주로 이월, 회고 노트.
- 보드/오늘 화면 상단에 이번 주 목표 칩 표시, 태스크 모달에서 목표 지정.
- "This week" 뷰: 이번 주 계획 시간 vs 실제 시간, 목표 진행률.

### M6. 백로그 강화
- 백로그 폴더(사이드바 "Add folder"), 폴더 간 드래그.
- 시간 지평(time horizon) 그룹: 이번 주 / 다음 주 / 이번 달 / 다음 달 / 언젠가.
- Snooze: "Snooze one day" / "Snooze one week" / 날짜 지정 — snoozeUntil 전까지 숨김, 그날 아침 오늘 열로 복귀.
- 마감일(due date): 카드에 표시, 지남/오늘 강조, 마감일 기준 정렬.
- 자동 아카이브: autoArchiveAfterDays 지난 미완료 백로그 → 아카이브, 아카이브 목록 + 복원 + 개수 표시.

### M7. 포커스 강화
- Focus 화면 상단 탭 "Focus" / "Pomodoro".
- 포모도로: 집중 N분 → 휴식 M분 순환, 휴식 시작/끝 알림(브라우저 Notification + 소리), 휴식 중 태스크 타이머 일시정지, `focus_sessions` 기록.
- "Next up": 현재 태스크 완료 시 다음 태스크 제안.
- 서브태스크 단위 타이머(기존 subtask-timing 확장).

### M8. 캘린더 보강
- 캘린더 일정을 태스크로 가져오기(이벤트 → 태스크, 링크 유지).
- 날짜별 워크로드 표시(보드 열 헤더에 계획 시간 / 임계치).
- 타임박스를 지정 캘린더에 이벤트로 쓰기(설정 > 캘린더 > 태스크 기본 캘린더). 기존 calendar-events create/update/delete 재사용, time_blocks에 externalEventId/calendarId 추가.

### M9 (후순위, 별도 확인 후). 통합 인박스, AI 자동 플랜
- 오른쪽 레일 소스: Gmail(별표/라벨), GitHub 이슈/PR, Linear, Notion — 목록에서 끌어서 태스크 생성, 링크 칩.
- AI autoplan: 규칙 메모리 + 내일 플랜 초안. LLM 키 필요.
이 마일스톤은 지시 받기 전에는 시작하지 않는다.

## 수용 기준 (모든 마일스톤 공통)
- `bun run typecheck`, `bun run lint`, 관련 unit test 통과. 새 API에는 라우트 테스트 추가.
- 마이그레이션은 drizzle generate로 만들고 기존 데이터에서 실행 가능해야 한다.
- 각 마일스톤 끝에 로컬에서 실제로 화면을 띄워 핵심 흐름 1회 이상 확인(스크린샷 첨부 경로 보고).
- 기존 기능(보드, 캘린더, 포커스, 이월) 회귀 없음.
