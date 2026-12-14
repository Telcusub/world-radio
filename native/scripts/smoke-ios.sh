#!/usr/bin/env bash
# Starts the iPhone app in the iOS Simulator and checks it really works, not just that it builds:
# it opens and keeps running, and the web app inside logs no JavaScript errors. Saves a screenshot and the log.
# Run by .github/workflows/native-build.yml on a Mac: native/scripts/smoke-ios.sh <App.app> <out-dir>
set -euo pipefail
APP_PATH=$1; OUT=$2; BUNDLE=io.github.telcusub.worldradio
mkdir -p "$OUT"

# The newest iPhone simulator this Mac has
UDID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
best = None
for runtime, devs in json.load(sys.stdin)["devices"].items():
    if "iOS" not in runtime: continue
    ver = tuple(int(x) for x in runtime.rsplit("iOS-", 1)[-1].split("-") if x.isdigit())
    for d in devs:
        if d["name"].startswith("iPhone") and (best is None or ver > best[0]): best = (ver, d["udid"], d["name"])
print(best[1]); print("Simulator:", best[2], ".".join(map(str, best[0])), file=sys.stderr)')
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP_PATH"

fail=0
pass() { echo "PASS  $1"; }
bad()  { echo "FAIL  $1"; fail=1; }

# --console-pty would block; send the app's own output (Capacitor prints the web page's console there) to files
xcrun simctl launch --stdout="$OUT/app-stdout.txt" --stderr="$OUT/app-stderr.txt" "$UDID" "$BUNDLE"
sleep 25
xcrun simctl io "$UDID" screenshot "$OUT/1-radio.png" >/dev/null

if xcrun simctl spawn "$UDID" launchctl list | grep -q "UIKitApplication:$BUNDLE"; then pass "the app starts and keeps running for 25 s"
else bad "the app is not running (crashed?)"; fi

cat "$OUT/app-stdout.txt" "$OUT/app-stderr.txt" > "$OUT/app-log.txt" 2>/dev/null || true
if grep -qE '\[error\]|ERROR MESSAGE|Uncaught' "$OUT/app-log.txt"; then
  bad "JavaScript errors from the web app:"; grep -E '\[error\]|ERROR MESSAGE|Uncaught' "$OUT/app-log.txt" | head -20
else pass "no JavaScript errors from the web app"; fi
if grep -q 'Loading app at' "$OUT/app-log.txt"; then pass "the web app was loaded"; else echo "NOTE  the log does not show the web app loading; check $OUT/1-radio.png"; fi

xcrun simctl shutdown "$UDID" || true
[ $fail = 0 ] && echo && echo "All launch checks passed"
exit $fail
