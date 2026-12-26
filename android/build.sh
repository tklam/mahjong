#!/usr/bin/env bash
# Builds android/build/mahjong.apk with the Android SDK tools only (no Gradle).
#   ANDROID_HOME  SDK path (default /opt/android-sdk)
#   ANDROID_JAR   android.jar to compile against (default: newest installed platform)
#   JAVA_HOME     JDK 17 or newer (default: the one on PATH)
#   KEYSTORE      signing key (default android/debug.keystore, created on first build)
set -euo pipefail
cd "$(dirname "$0")"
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
(cd build/dex && jar uf ../base.apk classes.dex)
"$BT/zipalign" -f -P 16 4 build/base.apk build/aligned.apk
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Mahjong debug"
"$BT/apksigner" sign --ks "$KEY" --ks-pass "pass:${KEYSTORE_PASS:-android}" --out build/mahjong.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/mahjong.apk | grep -E '^Verifies|v[23] scheme'
ls -lh build/mahjong.apk
