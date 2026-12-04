#!/usr/bin/env bash
# HyCalendar 타이머 Release 빌드 → ad-hoc 서명 → zip → 비밀값 검사
# 사용: apps/macos-timer/scripts/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# 기본은 ad-hoc 서명. 무료 Apple ID 개인 팀이 있으면 TEAM_ID=XXXXXXXXXX 로 실행한다
# (서명 ID는 SIGN_IDENTITY, 기본 "Apple Development"). 그러면 App Group을 macOS 형식
# <TEAMID>.com.hy.hycalendar.timer 로 바꿔 프로비저닝 프로필 없이 위젯과 공유한다.
TEAM_ID="${TEAM_ID:-}"
if [ -n "$TEAM_ID" ]; then
  APP_GROUP_ID="$TEAM_ID.com.hy.hycalendar.timer"
  SIGN_IDENTITY="${SIGN_IDENTITY:-Apple Development}"
else
  APP_GROUP_ID="group.com.hy.hycalendar.timer"
  SIGN_IDENTITY="-"
fi

APP_NAME="HyCalendar 타이머"
OUT="build"
DERIVED="$OUT/DerivedData"
APP="$OUT/$APP_NAME.app"
ZIP="$OUT/HyCalendarTimer.zip"

if command -v xcodegen >/dev/null 2>&1; then
  xcodegen generate --quiet
fi

# Xcode는 App Group entitlement가 있으면 프로비저닝 프로필을 요구한다.
# 그래서 빌드 단계 서명은 끄고, 아래에서 entitlements를 넣어 직접 ad-hoc 서명한다.
xcodebuild \
  -project HyCalendarTimer.xcodeproj \
  -scheme HyCalendarTimer \
  -configuration Release \
  -derivedDataPath "$DERIVED" \
  CODE_SIGNING_ALLOWED=NO \
  APP_GROUP_ID="$APP_GROUP_ID" \
  build | grep -E "error:|warning: |BUILD" || true

SRC="$DERIVED/Build/Products/Release/HyCalendarTimer.app"
[ -d "$SRC" ] || { echo "빌드 산출물이 없어요: $SRC" >&2; exit 1; }

rm -rf "$APP" "$ZIP"
ditto "$SRC" "$APP"

# entitlements의 $(APP_GROUP_ID)를 실제 값으로 바꾼 사본으로 서명한다.
sed "s/\$(APP_GROUP_ID)/$APP_GROUP_ID/g" Widget/HyCalendarTimerWidget.entitlements > "$OUT/widget.entitlements"
sed "s/\$(APP_GROUP_ID)/$APP_GROUP_ID/g" App/HyCalendarTimer.entitlements > "$OUT/app.entitlements"

# 안쪽(위젯)부터 서명해야 바깥 서명이 깨지지 않는다.
codesign --force --sign "$SIGN_IDENTITY" --timestamp=none \
  --entitlements "$OUT/widget.entitlements" \
  "$APP/Contents/PlugIns/HyCalendarTimerWidget.appex"
codesign --force --sign "$SIGN_IDENTITY" --timestamp=none \
  --entitlements "$OUT/app.entitlements" \
  "$APP"
codesign --verify --deep --strict "$APP"
echo "서명: $SIGN_IDENTITY · App Group: $APP_GROUP_ID"

ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"

# 산출물에 API 키(os_/cf_ + 16진수)·OAuth 토큰(osat_)·Bearer 값이 없는지 확인한다.
# 키는 실행 중 Keychain에만 있다.
SCAN="$(mktemp -d)"
trap 'rm -rf "$SCAN"' EXIT
ditto -x -k "$ZIP" "$SCAN"
if grep -rEaoh '(os|cf)_[0-9a-f]{16,}|osat_[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_.-]{8,}' "$SCAN" | grep -q .; then
  echo "산출물에서 키처럼 보이는 문자열을 찾았어요. 배포하지 마세요." >&2
  grep -rEaoh '(os|cf)_[0-9a-f]{16,}|osat_[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9_.-]{8,}' "$SCAN" | sed -E 's/(.{8}).*/\1…/' >&2
  exit 1
fi
echo "비밀값 검사 통과"

echo "앱: $(pwd)/$APP"
echo "ZIP: $(pwd)/$ZIP"
