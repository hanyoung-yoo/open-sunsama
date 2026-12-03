# AI 계획 초안 API (Hermes용)

HyCalendar는 LLM을 들고 있지 않다. 계획 에이전트(Hermes)가 매일 아침 REST API로 할 일·일정을 읽고, **초안 블록**(`isDraft: true`)을 만든다. 사용자가 앱에서 확정해야 실제 계획이 된다.

- 초안은 **구글 캘린더에 쓰지 않는다**. 확정하는 순간 기존 로직대로 할 일 채널의 캘린더(없으면 설정의 기본 캘린더)에 이벤트가 생긴다.
- 초안은 **알림 대상이 아니다**(시작 전·시작 넛지·전환·초과·종료 시점 푸시/메일 모두 건너뜀).
- 캘린더에서 점선 테두리·반투명·"초안" 표시. 날짜별 "모두 확정"/"모두 지우기", 블록별 우클릭(모바일은 상세 시트)으로 확정·삭제.

## 인증

API 키(`X-API-Key: os_...`). 필요한 스코프: `tasks:read`, `time-blocks:read`, `time-blocks:write`(일정 읽기에 `calendar:read`).

```bash
export HY_API=https://<api-host>
export HY_KEY=os_xxx
```

## 1. 읽기

```bash
# 오늘 할 일(미완료, Won't do·보관 제외가 기본)
curl -s "$HY_API/tasks?date=2026-12-04&completed=false" -H "X-API-Key: $HY_KEY"

# 빈칸 계산용: 그날 바쁜 구간 (구글 일정 + 확정 블록, 사용자 타임존 기준)
curl -s "$HY_API/time-blocks/busy?date=2026-12-04" -H "X-API-Key: $HY_KEY"
```

`/time-blocks/busy` 응답:

```json
{
  "success": true,
  "data": {
    "date": "2026-12-04",
    "timezone": "Asia/Seoul",
    "intervals": [
      { "start": "09:00", "end": "10:00", "startMin": 540, "endMin": 600, "source": "event", "id": "…", "title": "주간 회의" },
      { "start": "09:30", "end": "11:00", "startMin": 570, "endMin": 660, "source": "block", "id": "…", "title": "기획서" }
    ],
    "merged": [{ "start": "09:00", "end": "11:00" }]
  }
}
```

- 종일·취소·거절한 일정과 초안 블록은 빠진다. 확정 블록이 구글에 미러된 이벤트는 한 번만 센다.
- 자정을 넘는 일정은 그날 범위(00:00–24:00)로 잘린다.

## 2. 초안 만들기

```bash
# 다시 계획할 때는 먼저 그날 초안을 모두 지운다(확정 블록은 그대로)
curl -s -X DELETE "$HY_API/time-blocks/drafts?date=2026-12-04" -H "X-API-Key: $HY_KEY"
# → { "success": true, "data": { "deleted": 3 } }

# 초안 블록 생성 (할 일에 연결)
curl -s -X POST "$HY_API/time-blocks" \
  -H "X-API-Key: $HY_KEY" -H "Content-Type: application/json" \
  -d '{
    "taskId": "<task-uuid>",
    "title": "기획서 초안 쓰기",
    "date": "2026-12-04",
    "startTime": "10:00",
    "endTime": "11:30",
    "isDraft": true
  }'
```

`isDraft: true`면 `calendarId`/`externalEventId`를 보내도 무시된다.

## 3. 확정 (보통은 사용자가 앱에서)

```bash
# 날짜의 초안 모두 확정 → 확정된 블록 목록 반환
curl -s -X POST "$HY_API/time-blocks/drafts/confirm" \
  -H "X-API-Key: $HY_KEY" -H "Content-Type: application/json" -d '{"date":"2026-12-04"}'

# 블록 하나 확정
curl -s -X POST "$HY_API/time-blocks/<block-uuid>/confirm" -H "X-API-Key: $HY_KEY"

# 초안만 보기
curl -s "$HY_API/time-blocks?date=2026-12-04&draft=true" -H "X-API-Key: $HY_KEY"
```

주의: 구글 캘린더 쓰기는 웹 앱이 한다(`apps/web/src/lib/calendar-mirror.ts`). API로 확정하면 블록은 확정되지만, 사용자가 앱에서 확정해야 그 자리에서 구글에 쓰인다. 에이전트는 초안만 만들고 확정은 사용자에게 맡기는 것을 기본으로 한다.

## 4. 첫 동작(first step) 채우기

할 일마다 "맨 처음 할 아주 작은 동작" 한 줄(`firstStep`, 최대 200자)을 둘 수 있다. 시작 전 푸시가 `"10:00 투자 보고서 — 일단 작년 파일만 여세요"`처럼 이 줄로 시작하고, 집중 모드·할 일 카드에도 보인다. 비어 있으면 푸시는 `"5분만 해 볼까요?"`로 대신한다.

```bash
curl -s -X PATCH "$HY_API/tasks/<task-uuid>" \
  -H "X-API-Key: $HY_KEY" -H "Content-Type: application/json" \
  -d '{"firstStep": "작년 파일만 여세요"}'
# 지우기: {"firstStep": null}  (MCP: update_task / create_task 의 firstStep)
```

좋은 첫 동작은 2분 안에 끝나는 물리적 행동이다("보고서 쓰기" ✗ → "작년 보고서 파일 열기" ✓).

## 5. 밀린 하루 다시 짜기 (재계획)

### 5-1. 밀린 블록 찾기

```bash
curl -s "$HY_API/time-blocks/slipped?date=2026-12-04" -H "X-API-Key: $HY_KEY"
```

```json
{
  "success": true,
  "data": {
    "date": "2026-12-04",
    "timezone": "Asia/Seoul",
    "now": "2026-12-04T03:00:00.000Z",
    "blocks": [
      { "id": "…", "title": "기획서", "startTime": "09:00", "endTime": "10:00", "startedAt": null,
        "task": { "id": "…", "title": "기획서", "firstStep": null, "estimatedMins": 60, "…": "…" },
        "reasons": ["ended_incomplete", "not_started"] }
    ]
  }
}
```

확정 블록 중 할 일과 연결된 것만 본다. 사유 코드:

| 코드 | 뜻 |
| --- | --- |
| `ended_incomplete` | 끝날 시각이 지났는데 할 일이 미완료 |
| `not_started` | 시작 시각 + 5분(시작 넛지 시점)이 지났는데 한 번도 시작 안 함 |
| `overrunning` | 끝날 시각이 지났는데 타이머가 아직 돎 |

`startedAt`은 연결된 할 일 타이머가 블록 시작 30분 전~종료 사이에 처음 켜진 시각이다.

### 5-2. 대체 초안 만들기

밀린 블록을 옮길 때는 새 초안에 `replacesBlockId`로 원래 블록을 가리킨다. 원래 블록은 확정 전까지 그대로 있고, 캘린더에는 초안에 "↪ 이동" 표시, 원래 블록은 흐리게 취소선으로 보인다.

```bash
# 1) 빈칸 확인
curl -s "$HY_API/time-blocks/busy?date=2026-12-04" -H "X-API-Key: $HY_KEY"
# 2) (선택) 첫 동작을 더 작게 고친다
curl -s -X PATCH "$HY_API/tasks/<task-uuid>" -H "X-API-Key: $HY_KEY" \
  -H "Content-Type: application/json" -d '{"firstStep": "목차 세 줄만 적기"}'
# 3) 대체 초안
curl -s -X POST "$HY_API/time-blocks" \
  -H "X-API-Key: $HY_KEY" -H "Content-Type: application/json" \
  -d '{
    "taskId": "<task-uuid>",
    "title": "기획서",
    "date": "2026-12-04",
    "startTime": "15:00",
    "endTime": "15:45",
    "isDraft": true,
    "replacesBlockId": "<slipped-block-uuid>"
  }'
```

- `replacesBlockId`는 초안에서만 쓰인다(확정 블록으로 만들면 무시). 사용자의 **확정** 블록만 가리킬 수 있다(없으면 404, 초안이면 400).
- 한 원래 블록을 대체하는 초안은 **하나만** 둘 수 있다. 이미 있으면 409 — 기존 초안을 고치거나(`PATCH`) 지운 뒤 다시 만든다.
- 원래 블록이 이미 다른 초안으로 대체되었거나 삭제된 대체 초안은 확정되지 않는다(409, 아무것도 바뀌지 않음). 일괄 확정도 한 트랜잭션이라 하나라도 이런 초안이 있으면 전체가 409로 되돌아간다. 같은 초안을 다시 확정하거나 동시에 확정하면 한 번만 적용된다.
- 대체 초안은 `PATCH {isDraft:false}`로 확정할 수 없다(400). 확정 엔드포인트를 쓴다.
- 확정하면(`POST /time-blocks/<id>/confirm` 또는 `/drafts/confirm`) 원래 블록은 삭제되고, 원래 블록의 구글 일정 연결(`calendarId`/`externalEventId`)을 새 블록이 넘겨받는다. 응답 행에 `replacedBlockId`가 붙는다.
- 사용자가 **웹에서** 확정하면 웹이 그 구글 일정을 새 시간으로 옮긴다(calendar-mirror). API로만 확정하면 DB는 바뀌지만 구글 일정 시간은 사용자가 앱을 열어 동기화하기 전까지 예전 시간 그대로다.
- 다시 짤 때는 `DELETE /time-blocks/drafts?date=…`로 그날 초안을 지우고 새로 만든다(확정 블록은 안 지워진다).

### 5-3. 권장 절차

1. `GET /time-blocks/slipped?date=<오늘>` → 밀린 블록과 사유.
2. `GET /time-blocks/busy?date=<오늘>` → 남은 빈칸.
3. 사유별로: `not_started`면 블록을 짧게(25~45분) 쪼개고 `firstStep`을 더 작게, `overrunning`이면 이어지는 블록을 뒤로, `ended_incomplete`면 남은 양만큼 새 블록.
4. 각 대체 초안에 `replacesBlockId`. 오늘 안에 안 되면 다른 날짜로 초안을 만들거나 할 일을 `POST /tasks/:id/carry-over`.
5. 확정은 사용자가 앱에서.

## 6. 회고 데이터 (선택)

```bash
# 주간 메타인지 지표 (월~일, 사용자 타임존). weekStart는 그 주의 아무 날짜나 가능
curl -s "$HY_API/insights/weekly?weekStart=2026-11-30" -H "X-API-Key: $HY_KEY"

# 기간 내 지연·미완료·Won't do 사유
curl -s "$HY_API/insights/reasons?from=2026-11-30&to=2026-12-06" -H "X-API-Key: $HY_KEY"
```

다음 계획을 세울 때 `accuracy`(주별 평균 |실제−예상|/예상)로 예상 시간을 보정하고, `topReasons`로 자주 밀리는 원인을 피하는 데 쓸 수 있다. `startRate`는 확정 블록 중 시작 시각 ±10분 안에 시작된 비율(`days`에 요일별)이다. 낮은 요일·시간대에는 블록을 짧게 두고 첫 동작을 더 작게 잡는다.
