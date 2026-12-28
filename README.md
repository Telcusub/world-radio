# World Radio

Stream live radio stations from around the world, straight from your browser.

Open the app: https://telcusub.github.io/world-radio/

- Search by name, country, language or genre
- Islamic tab: Sunni Quran, Islamic talk and nasheed stations, A to Z, with Star all (open directly with #islamic)
- The Islamic list is built daily by `.github/workflows/islamic.yml` (`tools/build_islamic.py`): every Sunni Islamic station in the Radio Browser directory plus mp3quran.net Quran radios, sorted into Quran, Lectures & dawah, Nasheed, Mosque live and Islamic talk. Report: `data/report/summary.json`
- Hand-picked stations live in `islamic-extra.json` and always show in the Islamic list; `aka` adds other spellings for search
- "Add to Islamic list" under the dial adds or removes the playing station on your own device
- Podcasts: in Favs › Tech & AI, new episodes of over 200 English shows (AI, tech news, big ideas, science, space, startups, security, coding, world affairs) sit above the live stations. Playing one turns the display into a cassette with back 15, skip 30, speed and a bar you can drag; your place in every episode is kept on your device. `tools/podcasts.py` reads the shows named in `tools/podcasts-seeds.json` (by their number in Apple's podcast directory) every day into `data/podcasts.json` and tests the audio of each new episode. The new look can also search every podcast in that directory, straight from the phone. Report: `data/report/podcasts.json`
- Reconnects by itself if a stream drops, and moves to the next station if one is off air
- Resumes by itself when you come back after another app (video, call, voice note) took over the sound; phones don't let web pages restart sound while you are in another app
- 1980s Japanese clock-radio design: backlit LCD (green or amber, LIGHT key) with segment clock, level blocks and a tuning needle; glowing keys; 8 presets from your first 8 favorites; SLEEP timer (15/30/60/90 min); fonts Chakra Petch, Share Tech Mono and Audiowide (SIL OFL) are served from this repository
- Favorites and recently played stations are saved on your device
- Station directory from [Radio Browser](https://www.radio-browser.info), a free community database

## Security and privacy

- No accounts, no tracking, no ads. Favorites and settings stay in your own browser.
- A Content Security Policy lets the page run only its own code from this site, and blocks forms, frames and plug-ins.
- The HLS playback add-on ([hls.js](https://github.com/video-dev/hls.js) 1.7.4, Apache-2.0) and the Archivo font (SIL OFL 1.1) are served from this repository, not from outside sites. The add-on is loaded with an integrity check, so a changed file is refused.
- No referrer is sent to stations or the directory.
- Outside services the app talks to: [Radio Browser](https://www.radio-browser.info) for the station list, each station's own server for its audio and logo, each podcast's own server for its episodes, and [Apple's podcast directory](https://performance-partners.apple.com/search-api) for podcast covers, search and older episodes. The app sends it only the words you type into the podcast search, or the number of a show you open or follow.

## New look (test version)

https://telcusub.github.io/world-radio/next/ runs the same stations, lists and podcasts in three designs: Atlas Light (`?look=1`), Editorial Warm (`?look=2`) and Night Pulse (`?look=3`). You can switch in Settings. The first app is not changed by it. In `next/`: `core.js` holds lists, search and saved data, `player.js` the sound, `ui.js` the screens, `browse.js` the screens with every country, language and genre (with the station counts that `tools/places.py` writes to `data/places.json` every day), `style.css` the three looks. `colour.js` turns one picked colour into a full, readable set for each look. Home-screen icons are drawn by `tools/app-icons.mjs` and `tools/app-icons.py`; Settings chooses which one the phone saves. When a file changes, raise its `?v=` number in both `next/index.html` and `next/sw.js`. Fonts: Figtree, Nunito Sans, Source Serif 4, Source Sans 3 (SIL OFL). Flags: flag-icons (MIT). Icons: Lucide (ISC). The map uses Natural Earth data (public domain); the other drawings were made for this app.

## Tests

`python3 tests/app_test.py` runs the whole app in Chrome with every outside server simulated; `python3 tests/next_test.py` does the same for the new look, and `python3 tests/podcasts_test.py` tests the podcast collector, `python3 tests/places_test.py` the station counts, and `node tests/colour_test.js` checks that every colour stays readable.
