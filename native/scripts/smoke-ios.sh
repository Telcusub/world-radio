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

# Capacitor writes the web page's console to the system log
xcrun simctl spawn "$UDID" log show --last 5m --style compact --predicate 'process == "App"' > "$OUT/system-log.txt" 2>/dev/null || true
cat "$OUT/app-stdout.txt" "$OUT/app-stderr.txt" "$OUT/system-log.txt" > "$OUT/app-log.txt" 2>/dev/null || true
echo "      log: $(wc -l < "$OUT/app-log.txt") lines"
if grep -qE '\[error\]|ERROR MESSAGE|Uncaught' "$OUT/app-log.txt"; then
  bad "JavaScript errors from the web app:"; grep -E '\[error\]|ERROR MESSAGE|Uncaught' "$OUT/app-log.txt" | head -20
else pass "no JavaScript errors from the web app"; fi
if grep -q 'Loading app at' "$OUT/app-log.txt"; then pass "the log shows the web app loading"; else echo "NOTE  the log does not show the web app loading"; fi

# The screenshot must show the Radio screen: its LCD has a lime-green backlight (the default colour) that a blank
# or broken page would not have
python3 -m pip install --quiet --disable-pip-version-check --user --break-system-packages pillow >/dev/null 2>&1 \
  || python3 -m pip install --quiet --disable-pip-version-check pillow >/dev/null 2>&1 || true
lime=$(python3 - "$OUT/1-radio.png" <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB').resize((200, 430))
d = im.tobytes()
px = list(zip(d[0::3], d[1::3], d[2::3]))
n = sum(1 for r, g, b in px if g > 170 and 130 < r < 240 and b < 150 and g > r + 10)
print(round(100 * n / len(px), 1))
PY
) || lime=0
echo "      lime LCD backlight covers ${lime}% of the screenshot"
if python3 -c "import sys; sys.exit(0 if float('${lime:-0}') >= 3 else 1)"; then pass "the Radio screen (lime LCD) is drawn"
else bad "the screenshot does not show the Radio screen's lime LCD"; fi

xcrun simctl shutdown "$UDID" || true
[ $fail = 0 ] && echo && echo "All launch checks passed"
exit $fail
