# Google Play submission: Nyanjan にゃん雀

Checked against Google's help pages on 27 December 2026. Play Console's own prompts win if they differ.

## 1. Decide before the first upload

- **Package name:** `com.kokoro.mahjong`. It can never change after the first upload.
- **Developer account:** one-time registration and identity check at play.google.com/console. Your developer name and a contact email are public.
- **Testing rule:** personal accounts created after 13 November 2023 need a closed test with at least 12 testers opted in for 14 days in a row before they can apply for production. Invite 15 to 18 in case some leave.

## 2. Create your upload key (once)

Keep the file and password outside this repo, with a backup.

    keytool -genkeypair -keystore ~/mahjong-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000

Accept Play App Signing when offered. Google then holds the final signing key, and a lost upload key can be reset.

## 3. Build the bundle

    KEYSTORE=~/mahjong-upload.jks android/build.sh bundle      # writes android/build/mahjong.aab

For every later upload, raise `versionCode` (and `versionName`) in `android/AndroidManifest.xml` first.

The Play version is signed with a different key from `mahjong.apk`, so uninstall a sideloaded copy before installing from Play.

## 4. Publish the privacy policy

`docs/privacy.html` needs a public web address. With GitHub Pages (Settings > Pages > Deploy from branch > `main`, `/docs`) it becomes `https://tklam.github.io/mahjong/privacy.html`. On a free GitHub plan the repo must be public. Any other web host works too. The in-app notice is under Settings.

## 5. Store listing

| Field | File |
| --- | --- |
| Name, short and full description | `store/listing/en-US`, `zh-HK`, `zh-TW` |
| App icon, 512 × 512 | `store/graphics/icon-512.png` |
| Feature graphic, 1024 × 500 | `store/graphics/feature-graphic.png` |
| Phone screenshots, 1920 × 1080 | `store/graphics/screenshot-*.png` |
| 7-inch and 10-inch tablet screenshots | the same files fit the size rules |

Type: Game. Category: Board. Price: Free (a free app cannot become paid later). Contact email: yours to choose.

`node store/make-graphics.js` redraws the graphics after a visual change.

## 6. App content answers

These describe the current code. Review them again if you add ads, analytics, online play or purchases.

| Form | Answer |
| --- | --- |
| App access | All functions available without special access |
| Ads | No |
| Advertising ID | Not used |
| Data safety | No data collected, no data shared; no account creation |
| Government, financial, health features | None |
| News app | No |
| Target audience | 13 and over (suggested). Including younger ages brings in the Families policy. The animal characters may prompt a question about appeal to children |
| Content rating category | Game |
| Violence, sexual content, language, drugs | No |
| User interaction, location sharing, purchases | No |
| Real-money gambling, or prizes of value | No |
| Simulated gambling | Read the wording carefully. The game has points but no bets, stakes, chips or currency, which supports "No". Some rating bodies treat mahjong more strictly, notably in Korea, so describe it plainly if asked |

## 7. Release

1. Internal testing: upload `mahjong.aab` and install it on your own phone.
2. Closed testing: the 14-day test, if it applies to you.
3. Apply for production access, choose countries, then roll out.

## Test on a phone first

- [ ] Installs and opens in landscape; the camera cutout hides nothing
- [ ] Chinese text and tiles draw correctly
- [ ] Back button pauses a match, and exits from the main menu
- [ ] A match resumes after the app is closed
- [ ] Sound works, and stops when you leave the app
- [ ] On a tablet, both orientations are usable
