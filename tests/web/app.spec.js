// Web app behaviour that must keep working in the browser and, later, inside the native apps.
const { test, expect, STATIONS, open, status } = require('./helpers');

test.describe('start-up', () => {
  test('opens on the radio with an empty preset row and a running clock', async ({ page }) => {
    await open(page);
    await expect(page.locator('#vRadio')).toBeVisible();
    await expect(page.locator('#presets .pre')).toHaveCount(8);
    await expect(page.locator('#presets .pre.empty')).toHaveCount(8);
    await expect(page.locator('#digits .sg.on').first()).toBeAttached();
    await expect(page.locator('#stat')).toContainText('50,000 stations');
  });

  test('each navigation button opens its screen and updates the address', async ({ page }) => {
    await open(page);
    for (const [v, hash] of [['explore', '#explore'], ['islamic', '#islamic'], ['favs', '#favorites'], ['recent', '#recent']]) {
      await page.locator(`.nav[data-v="${v}"]`).click();
      await expect(page.locator(`.nav[data-v="${v}"]`)).toHaveAttribute('aria-current', 'true');
      await expect(page).toHaveURL(new RegExp(hash + '$'));
    }
    await page.locator('.nav[data-v="radio"]').click();
    await expect(page.locator('#vRadio')).toBeVisible();
  });
});

test.describe('explore', () => {
  test('lists stations, searches by name and filters with a chip', async ({ page }) => {
    await open(page, 'explore');
    await expect(page.locator('#list .st')).toHaveCount(STATIONS.length);
    await page.locator('#q').fill('jazz');
    await page.locator('#q').press('Enter');
    await expect(page.locator('#list .st')).toHaveCount(1);
    await expect(page.locator('#list .st b')).toHaveText('Charlie Jazz');
    await page.locator('#chips .chip', { hasText: 'Top worldwide' }).click();
    await expect(page.locator('#list .st')).toHaveCount(STATIONS.length);
    await page.locator('#chips .chip', { hasText: 'Somalia' }).click();
    await expect(page.locator('#list .st b').first()).toHaveText('Alpha FM');
    await expect(page.locator('#chips .chip', { hasText: 'Somalia' })).toHaveClass(/on/);
  });

  test('the filters key opens the country, language and genre panel', async ({ page }) => {
    await open(page, 'explore');
    await expect(page.locator('#fpanel')).toBeHidden();
    await page.locator('#kFilt').click();
    await expect(page.locator('#fpanel')).toBeVisible();
    await expect(page.locator('#cc option[value="SO"]')).toBeAttached();
    await page.locator('#cc').selectOption('KE');
    await expect(page.locator('#list .st b')).toHaveText(['Bravo Radio']);
    await expect(page.locator('#fbadge')).toHaveText('1');
  });
});

test.describe('playing', () => {
  test('plays a station, shows it in the dock and in Recent, and pauses', async ({ page }) => {
    await open(page, 'explore');
    await page.locator('#list .st .hit').first().click();
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
    await expect(page.locator('#dock')).toBeVisible();
    await expect(page.locator('#dName')).toHaveText('Alpha FM');
    await page.locator('#dPlay').click();
    await expect(page.locator('#dStatus .t')).toHaveText('Paused');
    await page.locator('.nav[data-v="recent"]').click();
    await expect(page.locator('#list .st b')).toHaveText(['Alpha FM']);
  });

  test('next and previous step through the list the station came from', async ({ page }) => {
    await open(page, 'explore');
    await page.locator('#list .st .hit').first().click();
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
    await page.locator('#dNext').click();
    await expect(page.locator('#dName')).toHaveText('Bravo Radio');
    await page.locator('.nav[data-v="radio"]').click();
    await page.locator('#prev').click();
    await expect(page.locator('#dName')).toHaveText('Alpha FM');
    await expect(status(page)).toHaveText('Live');
  });

  test('the last station is ready to play again after a restart', async ({ page }) => {
    await open(page, 'explore');
    await page.locator('#list .st .hit').nth(2).click();
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
    await page.reload();
    await page.locator('.nav[data-v="radio"]').click();
    await expect(status(page)).toHaveText('Tap play to pick up where you left off');
    await page.locator('#play').click();
    await expect(status(page)).toHaveText('Live');
    await expect(page.locator('#dName')).toHaveText('Charlie Jazz');
  });

  test('an off-air station is retried, then the next one plays', async ({ page }) => {
    await page.route(/^https:\/\/stream\.test\/alpha/, (r) => r.fulfill({ status: 404, body: 'gone' }));
    await open(page, 'explore');
    await page.locator('#list .st .hit').first().click();
    await expect(page.locator('#dName')).toHaveText('Bravo Radio', { timeout: 20000 });
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
  });
});

test.describe('favourites and presets', () => {
  test('starring a station fills preset 1, the Favs tab and survives a restart', async ({ page }) => {
    await open(page, 'explore');
    await page.locator('#list .st').nth(1).locator('.star').click();
    await expect(page.locator('#toast')).toHaveText('Saved to preset 1');
    await expect(page.locator('#fc')).toHaveText('1');
    await page.reload();
    await page.locator('.nav[data-v="favs"]').click();
    await expect(page.locator('#list .st b')).toHaveText(['Bravo Radio']);
    await page.locator('.nav[data-v="radio"]').click();
    await expect(page.locator('#presets .pre').first()).toContainText('Bravo Radio');
    await page.locator('#presets .pre').first().click();
    await expect(status(page)).toHaveText('Live');
    await expect(page.locator('#lcdPre')).toHaveText('Preset 1');
  });
});

test.describe('islamic', () => {
  test('shows the daily list with categories, country filter and search', async ({ page }) => {
    await open(page, 'islamic');
    await expect(page.locator('#count')).toContainText('Sunni Islamic stations from');
    const all = await page.locator('#list .st').count();
    expect(all).toBeGreaterThan(50);
    await expect(page.locator('#icats .chip').first()).toContainText('All (');
    await page.locator('#icats .chip', { hasText: /^Quran \(/ }).click();
    const quran = await page.locator('#list .st').count();
    expect(quran).toBeGreaterThan(0);
    expect(quran).toBeLessThan(all);
    await page.locator('#icats .chip').first().click();
    await page.locator('#icc').selectOption({ index: 1 });
    expect(await page.locator('#list .st').count()).toBeLessThan(all);
    await page.locator('#icc').selectOption('');
    await page.locator('#iq').fill('zzzz-no-such-station');
    await expect(page.locator('#count')).toContainText('No Islamic station matches');
  });

  test('hand-picked stations always appear, including the two HLS channels', async ({ page }) => {
    const extra = require('../../islamic-extra.json');
    const hls = extra.add.filter((s) => /\.m3u8/i.test(s.url) || s.hls == 1);
    expect(hls.length).toBeGreaterThanOrEqual(2);
    await open(page, 'islamic');
    await expect(page.locator('#count')).toContainText('Sunni Islamic stations from');
    for (const s of hls) await expect(page.locator(`#list .st[data-u="${s.stationuuid}"]`)).toHaveCount(1);
  });

  test('Star all stars the filtered list', async ({ page }) => {
    await open(page, 'islamic');
    await expect(page.locator('#count')).toContainText('Sunni Islamic stations from');
    await page.locator('#icats .chip', { hasText: /^Nasheed \(/ }).click();
    const n = await page.locator('#list .st').count();
    await page.locator('#starAll').click();
    await expect(page.locator('#starAll')).toHaveText('Unstar all');
    await expect(page.locator('#fc')).toHaveText(String(n));
  });
});

test.describe('sleep timer', () => {
  test('cycles 15, 30, 60, 90 minutes and off', async ({ page }) => {
    await open(page);
    for (const m of [15, 30, 60, 90]) {
      await page.locator('#kSleep').click();
      await expect(page.locator('#sleepLbl')).toHaveText(`Sleep ${m}`);
    }
    await page.locator('#kSleep').click();
    await expect(page.locator('#sleepLbl')).toHaveText('Sleep');
  });

  test('stops the radio when the time is up', async ({ page }) => {
    await page.clock.install();
    await open(page, 'explore');
    await page.locator('#list .st .hit').first().click();
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
    await page.locator('.nav[data-v="radio"]').click();
    await page.locator('#kSleep').click();
    await expect(page.locator('#sleepTxt')).toHaveText('Sleep 15m');
    await page.clock.fastForward('15:02');   // jump ahead, as when the phone sleeps
    await expect(status(page)).toHaveText('Sleep timer: good night');
    await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Play');
  });
});

test.describe('colour themes', () => {
  test('amber, a swatch and the fine-tune sliders change the display and are kept before first paint', async ({ page }) => {
    await open(page);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-light', 'lime');
    await page.locator('#kLight').click();
    await page.locator('#csw button[aria-label="Amber"]').click();
    await expect(html).toHaveAttribute('data-light', 'amber');
    await page.locator('#csw button[aria-label="Sky blue"]').click();
    await expect(html).toHaveAttribute('data-light', 'custom');
    await expect(page.locator('#cName')).toHaveText('Sky blue');
    await page.locator('#cHue').fill('100');
    await page.locator('#cHue').dispatchEvent('change');
    await expect(page.locator('#cName')).toHaveText('Your own colour');
    await page.locator('#cX').click();
    const bg = await html.evaluate((e) => e.style.getPropertyValue('--lcd-bg'));
    expect(bg).toContain('gradient');
    // boot.js must apply the saved colour before app.js runs
    await page.route(/app\.js/, (r) => r.fulfill({ body: '', contentType: 'text/javascript' }));
    await page.reload();
    await expect(html).toHaveAttribute('data-light', 'custom');
    expect(await html.evaluate((e) => e.style.getPropertyValue('--lcd-bg'))).toBe(bg);
  });
});

test.describe('moving favourites (WR1 code)', () => {
  test('a copied code restores favourites and settings on a fresh install', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await open(page, 'explore');
    await page.locator('#list .st').nth(0).locator('.star').click();
    await page.locator('#list .st').nth(3).locator('.star').click();
    await page.locator('.nav[data-v="radio"]').click();
    await page.locator('#kInfo').click();
    const code = await page.evaluate(() => {
      // the same packing the Copy button uses
      const o = {};
      for (const k of ['favs', 'recent', 'last', 'islMine', 'islHide', 'filters', 'vol', 'light', 'tint', 'tintVars', 'waveMove', 'resume']) {
        const v = localStorage.getItem('wr.' + k); if (v != null) o[k] = JSON.parse(v);
      }
      return 'WR1:' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
    });
    expect(code).toMatch(/^WR1:[A-Za-z0-9+/=]+$/);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.locator('#kInfo').click();
    await page.locator('#mvPaste').click();
    await page.locator('#mvText').fill('Here is my code: ' + code);
    await page.locator('#mvApply').click();
    await expect(page.locator('#toast')).toContainText('Restored: 2 new favourites');
    await page.waitForEvent('load');
    await expect(page.locator('#fc')).toHaveText('2');
  });

  test('a wrong code is refused without changing anything', async ({ page }) => {
    await open(page);
    await page.locator('#kInfo').click();
    await page.locator('#mvPaste').click();
    await page.locator('#mvText').fill('WR1:not-a-real-code!!');
    await page.locator('#mvApply').click();
    await expect(page.locator('#toast')).toContainText('That is not a World Radio code');
  });
});

test.describe('waveform and motion', () => {
  const frames = (page) => page.evaluate(() => new Promise((ok) => setTimeout(ok, 400)));
  test('the wave draws while live, and the Moving wave setting holds it still', async ({ page }) => {
    await open(page, 'explore');
    await page.locator('#list .st .hit').first().click();
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
    await page.locator('.nav[data-v="radio"]').click();
    const pixels = () => page.locator('#wave').evaluate((c) => c.toDataURL());
    const a = await pixels(); await frames(page); const b = await pixels();
    expect(a).not.toBe(b);
    await page.locator('#kInfo').click();
    await page.locator('#waveMove').uncheck();
    await page.locator('#sheetX').click();
    const c = await pixels(); await frames(page); const d = await pixels();
    expect(c).toBe(d);
  });

  test('the wave keeps moving with the phone set to Reduce Motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'explore');
    await page.locator('#list .st .hit').first().click();
    await expect(page.locator('#dStatus .t')).toHaveText('Live');
    await page.locator('.nav[data-v="radio"]').click();
    const pixels = () => page.locator('#wave').evaluate((c) => c.toDataURL());
    const a = await pixels(); await frames(page); const b = await pixels();
    expect(a).not.toBe(b);
  });
});
