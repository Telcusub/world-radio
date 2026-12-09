# World Radio for iPhone and Android

The web app (the repository's `index.html`, `app.js`, … at the top level) inside a [Capacitor](https://capacitorjs.com) shell.
Playback will move to a native player (AVPlayer on iPhone, Media3/ExoPlayer on Android) in the next steps, so it keeps
playing with the screen locked.

- `capacitor.config.json`: app ID `io.github.telcusub.worldradio`, name "World Radio"
- `scripts/copy-web.mjs`: copies the web app into `www/` (not stored in git); `npm run sync` copies and updates both apps
- `scripts/make-images.mjs`: draws the app icon and launch screen from `tools/app_icon_art.py` (the same art as the web icon);
  `npm run images` regenerates every size
- `android/`, `ios/`: the native projects. Built in the cloud by `.github/workflows/native-build.yml`; no Mac needed.

## Building yourself (optional)

Needs Node.js 24. Android needs Android Studio; iPhone needs a Mac with Xcode 26.

```
cd native
npm ci
npm run sync          # after any change to the web app
npx cap open android  # or: npx cap open ios
```

## Where to get a test build

Every pull request that touches the app builds both apps. On GitHub: the pull request › Checks › "Native apps (build)" ›
Summary › Artifacts: `world-radio-android-debug` (an APK you can install on an Android phone) and
`world-radio-ios-simulator` (for the iPhone Simulator only; phone builds come through TestFlight later).
