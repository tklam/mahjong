# Nyanjan にゃん雀

Offline mahjong against three computer players. Hong Kong rules by default; Japan (riichi) and Taiwan (16 tiles) are on the main menu.

- `web/` – the game. Plain HTML, CSS and JavaScript; open `web/index.html` in any browser.
  - `js/rules.js` tiles, shanten and scoring · `js/game.js` hand and match flow · `js/ai.js` computer players · `js/art.js` artwork · `js/ui.js` screens and input
- `android/` – a small full-screen WebView app around `web/`. Android 8.0 or newer, no permissions.
- `test/` – rule tests, computer-only matches and a Chromium UI run.

## Build and install

    sudo /opt/android-sdk/cmdline-tools/latest/bin/sdkmanager "platforms;android-36"   # once
    android/build.sh
    /opt/android-sdk/platform-tools/adb install -r android/build/mahjong.apk

`android/debug.keystore` is created on the first build. Keep it: updates must be signed with the same key.

## Google Play

`store/` has the listing text, graphics and [submission checklist](store/CHECKLIST.md). `docs/privacy.html` is the privacy policy.

## Test

    node --test test/rules.test.js
    node test/sim.js hk 25 3        # variant, matches, minimum fan
    node test/strength.js jp 1 0.5 45   # does skill 1 beat skill 0.5?
    node test/ui.js /tmp hk         # needs chromium; saves screenshots
