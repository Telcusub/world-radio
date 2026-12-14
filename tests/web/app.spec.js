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
  test('Copy and Paste carry favourites, the colour and settings to a fresh install', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, 'explore');
    await page.locator('#list .st').nth(0).locator('.star').click();
    await page.locator('#list .st').nth(3).locator('.star').click();
    await page.locator('.nav[data-v="radio"]').click();
    await page.locator('#kLight').click();
    await page.locator('#csw button[aria-label="Amber"]').click();
    await page.locator('#cX').click();
    await page.locator('#kInfo').click();
    await page.locator('#mvCopy').click();                       // the real button: packs the code and copies it
    await expect(page.locator('#toast')).toContainText('Copied 2 favourites');
    const code = await page.evaluate(() => navigator.clipboard.readText());
    expect(code).toMatch(/^WR1:[A-Za-z0-9+/=]+$/);
    await page.evaluate(() => localStorage.clear());              // a fresh install
    await page.reload();
    await expect(page.locator('#fc')).toHaveText('');
    await expect(page.locator('html')).toHaveAttribute('data-light', 'lime');
    await page.locator('#kInfo').click();
    await page.locator('#mvPaste').click();                      // reads the clipboard and restores at once
    await expect(page.locator('#toast')).toContainText('Restored: 2 new favourites');
    await page.waitForEvent('load');
    await expect(page.locator('#fc')).toHaveText('2');
    await expect(page.locator('html')).toHaveAttribute('data-light', 'amber');
  });

  test('a code pasted by hand, inside other text, also works', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, 'explore');
    await page.locator('#list .st').nth(1).locator('.star').click();
    const code = await page.evaluate(() => 'WR1:' + btoa(JSON.stringify({ favs: JSON.parse(localStorage.getItem('wr.favs')) })));
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.evaluate(() => navigator.clipboard.writeText('no code on the clipboard'));
    await page.locator('.nav[data-v="radio"]').click();
    await page.locator('#kInfo').click();
    await page.locator('#mvPaste').click();                      // nothing usable copied: the box opens for typing
    await expect(page.locator('#mvBox')).toBeVisible();
    await page.locator('#mvText').fill('Here is my code:\n' + code.slice(0, 20) + '\n' + code.slice(20));
    await page.locator('#mvApply').click();
    await expect(page.locator('#toast')).toContainText('Restored: 1 new favourite');
    await page.waitForEvent('load');
    await expect(page.locator('#fc')).toHaveText('1');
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

test.describe('Back button (Android Back key, swipe back)', () => {
  test('Back from any tab returns to the Radio screen, and Back closes a panel first', async ({ page }) => {
    await open(page);
    await page.locator('.nav[data-v="explore"]').click();
    await page.locator('.nav[data-v="favs"]').click();         // tab to tab: still one step from Radio
    await page.goBack();
    await expect(page.locator('#vRadio')).toBeVisible();
    await expect(page.locator('.nav[data-v="radio"]')).toHaveAttribute('aria-current', 'true');
    await page.locator('.nav[data-v="islamic"]').click();
    await page.goBack();
    await expect(page.locator('#vRadio')).toBeVisible();
    await page.locator('#kInfo').click();
    await expect(page.locator('#sheet')).toBeVisible();
    await page.goBack();                                       // closes the panel, stays on Radio
    await expect(page.locator('#sheet')).toBeHidden();
    await expect(page.locator('#vRadio')).toBeVisible();
    await page.locator('#kLight').click();
    await expect(page.locator('#cSheet')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#cSheet')).toBeHidden();
    await expect(page.locator('#vRadio')).toBeVisible();
  });

  test('reloading inside a tab keeps Back working', async ({ page }) => {
    await open(page);
    await page.locator('.nav[data-v="recent"]').click();
    await page.reload();
    await expect(page.locator('.nav[data-v="recent"]')).toHaveAttribute('aria-current', 'true');
    await page.goBack();
    await expect(page.locator('#vRadio')).toBeVisible();
  });
});

test.describe('newer Explore and Islamic behaviour', () => {
  test('search follows your typing after a short pause, from two letters', async ({ page }) => {
    await open(page, 'explore');
    await expect(page.locator('#list .st')).toHaveCount(STATIONS.length);
    await page.locator('#q').pressSequentially('j');
    await page.waitForTimeout(900);
    await expect(page.locator('#list .st')).toHaveCount(STATIONS.length);   // one letter: no search yet
    await page.locator('#q').pressSequentially('azz');
    await expect(page.locator('#list .st b')).toHaveText(['Charlie Jazz']);
  });

  test('Undo after Star all puts the favourites back', async ({ page }) => {
    await open(page, 'islamic');
    await expect(page.locator('#count')).toContainText('Sunni Islamic stations from');
    await page.locator('#icats .chip', { hasText: /^Nasheed \(/ }).click();
    await page.locator('#starAll').click();
    await expect(page.locator('#toast .tact')).toHaveText('Undo');
    await expect(page.locator('#fc')).not.toHaveText('');
    await page.locator('#toast .tact').click();
    await expect(page.locator('#toast')).toHaveText('Favorites put back as they were');
    await expect(page.locator('#fc')).toHaveText('');
    await expect(page.locator('#starAll')).toHaveText('Star all');
  });

  test('when the directory drops out mid-list, Try again loads the rest', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...STATIONS[i % 5], stationuuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Station ${String(i).padStart(2, '0')}`, url: `https://stream.test/m${i}`, url_resolved: `https://stream.test/m${i}` }));
    let down = true;                                           // the first page loads; the next one fails
    await page.route(/radio-browser\.info\/json\/stations\/search/, (r) => {
      const off = Number(new URL(r.request().url()).searchParams.get('offset') || 0);
      if (off > 0 && down) return r.abort();
      return r.fulfill({ json: many.slice(off, off + 40), headers: { 'access-control-allow-origin': '*' } });
    });
    await open(page, 'explore');
    await expect(page.locator('#list .st')).toHaveCount(40);
    await page.locator('#more').scrollIntoViewIfNeeded();      // scrolling down asks for more by itself
    await expect(page.locator('#more')).toHaveText('Try again');
    await expect(page.locator('#count')).toContainText("isn't reachable right now");
    down = false;
    await page.locator('#more').click();
    await expect(page.locator('#list .st')).toHaveCount(60);
  });
});
