#!/usr/bin/env bash
# Builds with the Android SDK tools only (no Gradle).
#   build.sh          android/build/mahjong.apk, to install directly
#   build.sh bundle   android/build/mahjong.aab, to upload to Google Play (needs KEYSTORE, see store/CHECKLIST.md)
#   ANDROID_HOME  SDK path (default /opt/android-sdk)
#   ANDROID_JAR   android.jar to compile against (default: newest installed platform)
#   JAVA_HOME     JDK 17 or newer (default: the one on PATH)
#   KEYSTORE      signing key (default android/debug.keystore, created on first build)
#   KEY_ALIAS     bundle only: key name inside KEYSTORE (default upload)
#   KEYSTORE_PASS password; if unset, a bundle build asks for it
set -euo pipefail
MODE=${1:-apk}
[ "$MODE" = apk ] || [ "$MODE" = bundle ] || { echo "usage: build.sh [apk|bundle]" >&2; exit 1; }
[ -n "${KEYSTORE:-}" ] && KEYSTORE=$(realpath "$KEYSTORE")
cd "$(dirname "$0")"
if [ "$MODE" = bundle ] && [ ! -f "${KEYSTORE:-}" ]; then echo "Set KEYSTORE to your Play upload key. See store/CHECKLIST.md" >&2; exit 1; fi
SDK=${ANDROID_HOME:-/opt/android-sdk}
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"
BT=$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)
[ -n "$BT" ] || { echo "No build-tools in $SDK. Run: sdkmanager \"build-tools;36.0.0\"" >&2; exit 1; }
JAR=${ANDROID_JAR:-$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1 || true)}
[ -f "$JAR" ] || { echo "No Android platform in $SDK. Run: sudo $SDK/cmdline-tools/latest/bin/sdkmanager \"platforms;android-36\"" >&2; exit 1; }
KEY=${KEYSTORE:-debug.keystore}
rm -rf ./build && mkdir -p build/{classes,dex,assets}
cp -r ../web build/assets/web
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml -A build/assets --java build/gen build/res.zip
javac -nowarn -Xlint:-options -source 17 -target 17 -classpath "$JAR" -d build/classes $(find src build/gen -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output build/dex $(find build/classes -name '*.class')

if [ "$MODE" = bundle ]; then
  # An app bundle holds the same files with protobuf resources, assembled by Google's bundletool.
  BV=1.18.3 BSHA=a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29
  TOOL=${XDG_CACHE_HOME:-$HOME/.cache}/mahjong-build/bundletool-$BV.jar
  if [ ! -f "$TOOL" ]; then
    mkdir -p "$(dirname "$TOOL")"
    curl -fsSL -o "$TOOL.part" "https://github.com/google/bundletool/releases/download/$BV/bundletool-all-$BV.jar"
    mv "$TOOL.part" "$TOOL"
  fi
  echo "$BSHA  $TOOL" | sha256sum -c --quiet
  "$BT/aapt2" link --proto-format -o build/proto.zip -I "$JAR" --manifest AndroidManifest.xml -A build/assets build/res.zip
  mkdir -p build/base/{manifest,dex}
  unzip -q build/proto.zip -d build/base
  mv build/base/AndroidManifest.xml build/base/manifest/
  cp build/dex/classes.dex build/base/dex/
  jar cMf build/base.zip -C build/base .
  java -jar "$TOOL" build-bundle --modules=build/base.zip --output=build/mahjong.aab
  java -jar "$TOOL" validate --bundle=build/mahjong.aab >/dev/null
  export KEYSTORE_PASS=${KEYSTORE_PASS:-}
  jarsigner -keystore "$KEY" ${KEYSTORE_PASS:+-storepass:env KEYSTORE_PASS} -sigalg SHA256withRSA -digestalg SHA-256 build/mahjong.aab "${KEY_ALIAS:-upload}" >/dev/null
  jarsigner -verify build/mahjong.aab | grep verified
  ls -lh build/mahjong.aab
  exit
fi

(cd build/dex && jar uf ../base.apk classes.dex)
"$BT/zipalign" -f -P 16 4 build/base.apk build/aligned.apk
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Mahjong debug"
"$BT/apksigner" sign --ks "$KEY" --ks-pass "pass:${KEYSTORE_PASS:-android}" --out build/mahjong.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/mahjong.apk | grep -E '^Verifies|v[23] scheme'
ls -lh build/mahjong.apk
