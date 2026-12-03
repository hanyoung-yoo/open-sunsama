# HyCalendar 타이머 (macOS)

Open Sunsama 서버의 태스크 타이머와 뽀모도로를 macOS에서 다루는 SwiftUI 앱(macOS 14+). Tauri 앱(`apps/desktop`)과는 별개입니다.

- **메뉴바 아이콘**: 플로팅 보이기/숨기기, 오늘 할 일에서 시작, 정지, 모드 전환, 설정, 종료. 메뉴바에는 아이콘만 있고 카운트다운은 표시하지 않습니다.
- **플로팅 패널**: 작은 반투명 창으로, 모든 Space와 전체화면 앱 위에 뜨고 눌러도 포커스를 가져가지 않습니다. 끌어서 옮기면 위치를 기억합니다. 전역 단축키 **⌥⌘P**로 켜고 끕니다(Carbon 핫키라 손쉬운 사용 권한이 필요 없습니다).
- **위젯**: Small은 현재 할 일, 시간, 시작·정지 버튼을 보여 줍니다. Medium은 여기에 오늘 미완료 할 일 3개와 각각의 ▶ 버튼을 더합니다.

| 항목 | 값 |
| --- | --- |
| 앱 bundle id | `com.hy.hycalendar.timer` |
| 위젯 bundle id | `com.hy.hycalendar.timer.widget` |
| App Group | `group.com.hy.hycalendar.timer` (ad-hoc) / `<TEAMID>.com.hy.hycalendar.timer` (개인 팀 서명) |
| 기본 서버 | `https://s-macbook-air.tail55f774.ts.net:4444` |
| 필요한 API 키 권한 | `tasks:read`, `tasks:write` |

## 빌드

```bash
brew install xcodegen            # 처음 한 번
cd apps/macos-timer
xcodegen generate                # project.yml → HyCalendarTimer.xcodeproj (생성물도 커밋함)
./scripts/build.sh               # Release 빌드 → ad-hoc 서명 → zip → 비밀값 검사
```

산출물(git에 들어가지 않음):

- `build/HyCalendar 타이머.app`
- `build/HyCalendarTimer.zip`

`build.sh`는 zip을 풀어 API 키(`os_`/`cf_` + 16진수), OAuth 토큰(`osat_`), `Bearer <값>` 패턴을 찾습니다. 하나라도 나오면 실패합니다.

테스트:

```bash
xcodebuild -project HyCalendarTimer.xcodeproj -scheme HyCalendarTimer \
  -derivedDataPath build/DerivedData CODE_SIGNING_ALLOWED=NO test
```

App Group entitlement가 있으면 Xcode가 프로비저닝 프로필을 요구합니다. 그래서 빌드할 때는 서명을 끄고(`CODE_SIGNING_ALLOWED=NO`), `build.sh`가 entitlements를 넣어 직접 서명합니다. 위젯을 먼저 서명하고 앱을 나중에 서명합니다.

## 설치 (MacBook Pro)

1. `HyCalendarTimer.zip`을 옮겨 풀고 `HyCalendar 타이머.app`을 `~/Applications` 또는 `/Applications`에 둡니다.
2. 서명이 ad-hoc이라 처음 열 때 Gatekeeper가 막습니다. Finder에서 우클릭 → 열기로 열거나 `xattr -dr com.apple.quarantine "/Applications/HyCalendar 타이머.app"`를 실행합니다.
3. 처음 실행하면 설정 창이 뜹니다. 서버 주소를 확인하고 API 키를 넣은 뒤 **저장**과 **연결 확인**을 누릅니다.
   - API 키는 Keychain에만 저장됩니다. 소스, xcconfig, Info.plist, 앱 번들, zip, App Group 어디에도 들어가지 않습니다.
   - ad-hoc 빌드는 다시 빌드할 때마다 코드 서명이 바뀝니다. 그래서 새 빌드를 처음 실행하면 macOS가 Keychain 접근을 묻습니다. 그때 "항상 허용"을 누르세요.
4. 위젯은 바탕화면 우클릭 → 위젯 편집 → "HyCalendar 타이머"에서 추가합니다(아래 **위젯과 자격증명** 참고).

## 동작 규칙

- **원본은 서버**입니다. 12초마다 받아 오고 버튼을 누른 직후에도 다시 받습니다. 숫자는 받아 둔 시각으로 1초마다 로컬에서 계산하므로 서버를 매초 부르지 않습니다. 잠자기에서 깨어나면(`NSWorkspace.didWakeNotification`) 바로 다시 받습니다.
- **일반 모드**에서는 ▶/⏸가 할 일 타이머 시작과 정지(`/tasks/:id/timer/start|stop`)이고, 경과 시간을 표시합니다.
- **뽀모도로 모드**는 웹 `usePomodoro.ts`와 같습니다.
  - 집중과 휴식을 번갈아 하고, 길이는 `user.preferences.pomodoro`(기본 25/5)를 따릅니다.
  - 할 일 타이머는 집중 구간에만 돕니다.
  - 구간마다 `focus_sessions`에 기록합니다. 끝까지 마친 구간은 `completed`, 건너뛰거나 정지한 구간은 `cancelled`입니다.
  - 구간이 끝나면 알림과 소리를 냅니다.
  - 일시정지는 없습니다(웹과 동일). 시작, 건너뛰기, 정지만 있습니다.
- **소유권**:
  - 이 앱이 만든 세션 id는 `~/Library/Application Support/HyCalendarTimer/pomodoro-ledger.json`에 기록하고, 구간 전환은 이 앱이 만든 세션에만 합니다.
  - 웹 등 다른 곳에서 시작해 진행 중인 세션은 **읽기 전용**으로 보여 줍니다. 그런 세션은 전환하거나 종료하지 않고, 진행 중에는 새 뽀모도로도 시작하지 않습니다.
  - 진행 중인(`running`, `endedAt` 없음) 세션이 없으면 지난 구간을 현재 구간으로 표시하지 않습니다.
- **재시작·중복 실행·수면**:
  - 모든 전환은 장부 파일 잠금(`flock`) 안에서 디스크의 최신 상태를 다시 읽고 합니다.
  - 다음 상태를 먼저 저장한 뒤 서버를 부릅니다. 그래서 중간에 꺼지더라도 끝난 구간을 두 번 마감하거나 새 구간을 두 번 만들지 않습니다.
  - 새 구간을 만들다가 응답을 받지 못했으면, 다시 켰을 때 서버 목록에서 같은 `startedAt`의 세션을 찾아 이어 씁니다. 다시 만드는 것은 그 시도 뒤에 받은 목록에도 그 세션이 없을 때뿐입니다.
  - 앱은 하나만 실행되며, 두 번째로 띄운 것은 스스로 종료합니다.
  - 구간 끝을 90초 넘게 지나서야 알아챘다면(잠자기, 앱 종료) 그 구간을 원래 끝난 시각으로 한 번만 마감합니다. 다음 구간은 그 시각부터 셉니다. 다음 구간까지 이미 끝났으면 구간을 몰아서 만들지 않고 사이클을 끝냅니다.
  - 이 경우 서버의 할 일 타이머는 잠자는 동안에도 흘러 있습니다. 정지 API가 "지금"으로만 멈출 수 있기 때문이며, 알려진 제약입니다.
- 이 규칙들은 `Core/PomodoroEngine.swift`(순수 함수)와 `Core/PomodoroCoordinator.swift`에 있고, `Tests/`의 XCTest로 검증합니다.

## 위젯과 자격증명

위젯 프로세스는 **API 키를 갖지 않습니다**.

- 본 앱이 서버에서 받은 표시용 상태(할 일 제목, 시각)를 App Group에 씁니다. 위젯은 그것만 읽어 그립니다.
- 위젯 버튼(`Button(intent:)` + AppIntent)은 앱을 열지 않고 실행됩니다. 명령(시작할 할 일 id 또는 정지)을 App Group에 남기고 Darwin 알림으로 본 앱을 깨운 뒤 `WidgetCenter.shared.reloadAllTimelines()`를 부릅니다.
- 실제 API 호출은 본 앱 프로세스가 Keychain의 키로 합니다. 명령은 2분이 지나면 버려집니다.
- **본 앱이 실행 중이어야** 버튼이 동작합니다. 설정의 "로그인할 때 실행"을 켜 두세요.

검토하고 시험한 방식:

1. **공유 Keychain access group**: ad-hoc 서명에 `keychain-access-groups`를 넣으면 AMFI가 실행 즉시 앱을 SIGKILL(종료 코드 137)합니다. 이 entitlement는 프로비저닝 프로필이 있어야 하는 제한 entitlement라서 쓸 수 없습니다.
2. **채택한 방식**: 키는 본 앱에만 두고 위젯은 명령만 전달합니다. 평문 파일, 번들 주입, 접근 제어 없는 공유는 쓰지 않습니다. Keychain 항목은 데이터 보호 Keychain에 먼저 저장해 보고, ad-hoc 서명이라 막히면 로그인 Keychain에 저장합니다. 로그인 Keychain 항목은 만든 앱의 서명에만 열립니다.
3. **App Group 자체의 제약(확인됨)**: 이 Mac(macOS 26.6)에서 ad-hoc 서명과 `group.` 형식 ID로 실행하면, 본 앱이 자기 App Group 컨테이너에 쓰는 순간 `open()`에서 멈춥니다. macOS의 "다른 앱의 데이터 접근" 사용자 승인을 기다리는 것입니다(`sample`로 확인).
   - 본 앱은 사용자가 한 번 허용하면 되지만, 백그라운드에서 도는 위젯 확장은 승인 창을 띄울 수 없습니다.
   - 따라서 **ad-hoc 빌드에서는 위젯 표시와 버튼이 실제로 동작하지 않을 가능성이 높습니다.** 위젯 등록 자체(`pluginkit`)는 됩니다.
   - 설정 창의 "위젯 연결(App Group)" 줄에 점검 결과가 나옵니다.

**해결: 무료 Apple ID 개인 팀으로 서명**

macOS는 팀 ID로 시작하는 App Group(`<TEAMID>.…`)을 프로필 없이 팀 ID 일치만으로 허용합니다. 그래서 승인 창 없이 위젯과 데이터를 공유할 수 있을 것으로 봅니다. 이 Mac에는 팀이 없어 검증하지 못했습니다.

1. Xcode → Settings → Accounts에 Apple ID를 추가하고 "Manage Certificates"에서 Apple Development 인증서를 만듭니다.
2. 팀 ID를 확인합니다(`security find-identity -v -p codesigning`의 괄호 안 값).
3. `TEAM_ID=XXXXXXXXXX ./scripts/build.sh`를 실행합니다. App Group이 `XXXXXXXXXX.com.hy.hycalendar.timer`로 바뀌고 "Apple Development"로 서명됩니다.

개인 팀으로 서명해도 공유 Keychain(1번)은 여전히 쓰지 않습니다. 키는 본 앱에만 있습니다.

## 구조

```
apps/macos-timer/
├── project.yml                # XcodeGen 정의 (HyCalendarTimer.xcodeproj는 생성물, 함께 커밋)
├── App/                       # 메뉴바 앱: 상태(AppModel), 플로팅 패널, 설정, 핫키, 알림
├── Core/                      # 앱+테스트: APIClient, Keychain, 뽀모도로 엔진/코디네이터
├── Shared/                    # 앱+위젯+테스트: App Group, 위젯 스냅샷, 명령 큐, 시간 계산 (키 없음)
├── Widget/                    # WidgetKit 확장 + AppIntent (키 없음)
├── Tests/                     # XCTest
└── scripts/build.sh
```
