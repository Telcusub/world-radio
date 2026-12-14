"""Starts the Android app on an emulator and checks it really works, not just that it builds:
it opens without crashing, the web app inside draws its screens with no JavaScript errors, a tab can be opened,
and the Back key returns to the Radio screen and then leaves the app.
Run by .github/workflows/native-build.yml inside the emulator: python3 native/scripts/smoke-android.py <apk> <out-dir>
Screenshots and the log go to <out-dir> and are kept with the run."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

APP = 'io.github.telcusub.worldradio'
apk, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)


def adb(*a, check=True):
    return subprocess.run(['adb', *a], check=check, capture_output=True, text=True).stdout


def shot(name):
    with open(os.path.join(out, name + '.png'), 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], check=True, capture_output=True).stdout)


def screen():
    """Everything on screen that has a label, including the web page inside the app (the WebView shares its
    accessibility tree), as (text, centre x, centre y)."""
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml', check=False)
    xml = adb('shell', 'cat', '/sdcard/ui.xml', check=False)
    items = []
    try:
        for n in ET.fromstring(xml[xml.index('<'):]).iter('node'):
            label = (n.get('text') or '') or (n.get('content-desc') or '')
            m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds') or '')
            if label and m:
                x1, y1, x2, y2 = map(int, m.groups())
                items.append((label.strip(), (x1 + x2) // 2, (y1 + y2) // 2, y1))
    except (ValueError, ET.ParseError):
        pass
    return items


def wait_for(label, timeout=40):
    end, seen = time.time() + timeout, []
    while time.time() < end:
        seen = screen()
        # a system "… isn't responding" box (often the emulator's own home screen just after boot) covers
        # everything: choose Wait and look again
        if any("isn't responding" in t for t, *_ in seen):
            wait = next((i for i in seen if i[0].casefold() == 'wait'), None)
            print('      closing a system "isn\'t responding" message', flush=True)
            if wait:
                adb('shell', 'input', 'tap', str(wait[1]), str(wait[2]))
            time.sleep(2)
            continue
        for item in seen:
            if item[0].casefold().startswith(label.casefold()):   # labels may be shown in capitals (CSS uppercase)
                return item
        time.sleep(2)
    # not found: show what was on screen, so the log explains the failure
    print(f'      "{label}" not found; on screen: ' + '; '.join(f'{t!r}@{x},{y}' for t, x, y, _ in seen[:80]), flush=True)
    return None


def running():
    return bool(adb('shell', 'pidof', APP, check=False).strip())


def in_front():
    acts = adb('shell', 'dumpsys', 'activity', 'activities', check=False)
    line = next((l for l in acts.splitlines() if 'mResumedActivity' in l or 'topResumedActivity' in l), '')
    return APP in line


failures = []


def check(ok, what):
    print(('PASS  ' if ok else 'FAIL  ') + what, flush=True)
    if not ok:
        failures.append(what)


time.sleep(15)                                  # let a freshly booted emulator settle before starting
adb('install', '-r', apk)
print('Screen: ' + adb('shell', 'wm', 'size').strip(), flush=True)
adb('logcat', '-c')
adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity')

radio = wait_for('Previous station')            # the Prev key's label on the Radio screen
shot('1-radio')
bars = adb('shell', 'dumpsys', 'window', check=False)
m = re.search(r'statusBars[^\n]*?frame=\[\d+,\d+\]\[\d+,(\d+)\]', bars)
status_bottom = int(m.group(1)) if m else None
tops = [(t, top) for t, x, y, top in screen() if top > 0]
if radio and tops:
    first = min(tops, key=lambda i: i[1])
    print(f'      status bar ends at y={status_bottom}; highest item on the Radio screen: {first[0]!r}, top edge at y={first[1]}', flush=True)
    if status_bottom is not None:
        check(first[1] >= status_bottom, 'the Radio screen starts below the status bar, not under it')
check(running(), 'the app starts and keeps running')
check(radio is not None, 'the Radio screen is drawn inside the app')

explore = wait_for('Explore', 10)
if explore:
    adb('shell', 'input', 'tap', str(explore[1]), str(explore[2]))
    found = wait_for('Top worldwide', 20)                 # the first chip, only on the Explore screen
    shot('2-explore')
    check(found is not None, 'tapping Explore opens the Explore screen')
else:
    check(False, 'the Explore tab button is on screen')

adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
back = wait_for('Previous station', 20)
shot('3-after-back')
check(back is not None and in_front(), 'Back from Explore returns to the Radio screen and stays in the app')

adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
time.sleep(3)
check(not in_front(), 'Back on the Radio screen leaves the app')

log = adb('logcat', '-d', check=False)
with open(os.path.join(out, 'logcat.txt'), 'w') as f:
    f.write(log)
crash = [l for l in log.splitlines() if 'FATAL EXCEPTION' in l or ('AndroidRuntime' in l and APP in l)]
js = [l for l in log.splitlines() if 'Capacitor/Console' in l and re.search(r'\bE\b|Uncaught|Error', l)]
check(not crash, 'no crash in the log')
check(not js, 'no JavaScript errors from the web app' + ('' if not js else ':\n    ' + '\n    '.join(js[:10])))

print(f'\n{len(failures)} problem(s)' if failures else '\nAll launch checks passed')
sys.exit(1 if failures else 0)
