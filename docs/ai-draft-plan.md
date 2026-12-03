# AI 계획 초안 API (Hermes용)

HyCalendar는 LLM을 들고 있지 않다. 계획 에이전트(Hermes)가 매일 아침 REST API로 할 일·일정을 읽고, **초안 블록**(`isDraft: true`)을 만든다. 사용자가 앱에서 확정해야 실제 계획이 된다.

- 초안은 **구글 캘린더에 쓰지 않는다**. 확정하는 순간 기존 로직대로 할 일 채널의 캘린더(없으면 설정의 기본 캘린더)에 이벤트가 생긴다.
- 초안은 **알림 대상이 아니다**(시작 전·종료 시점 푸시/메일 모두 건너뜀).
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

## 4. 회고 데이터 (선택)

```bash
# 주간 메타인지 지표 (월~일, 사용자 타임존). weekStart는 그 주의 아무 날짜나 가능
curl -s "$HY_API/insights/weekly?weekStart=2026-11-30" -H "X-API-Key: $HY_KEY"

# 기간 내 지연·미완료·Won't do 사유
curl -s "$HY_API/insights/reasons?from=2026-11-30&to=2026-12-06" -H "X-API-Key: $HY_KEY"
```

다음 계획을 세울 때 `accuracy`(주별 평균 |실제−예상|/예상)로 예상 시간을 보정하고, `topReasons`로 자주 밀리는 원인을 피하는 데 쓸 수 있다.
