#!/bin/bash
# Build Śpiewnik's Android app (android-native/) as an UNSIGNED bundle for Martin to sign with the upload key.
# Usage: android-native/build.sh   (VC=7 VN=2.0.4 by default; raise both for every Play upload)
#   GOOGLE_WEB_CLIENT_ID=…  the "Web" OAuth client ID Supabase's Google provider uses (public, not a secret). Without it the app
#                           signs in with Google in a browser tab instead of Google's account sheet.
# Needs: JDK 17+ (21 for the tests), the Android SDK (platforms;android-36) at $ANDROID_HOME, Gradle 8.11+ (./gradlew downloads it).
# Output: android-native/spiewnik-<VN>-vc<VC>-unsigned.aab
set -e
cd "$(dirname "$0")"
VC=${VC:-7}; VN=${VN:-2.0.4}
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Android/sdk}
[ -f local.properties ] || echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew --no-daemon -q :app:bundleRelease -Pvc=$VC -Pvn=$VN ${GOOGLE_WEB_CLIENT_ID:+-PspiewnikGoogleWebClientId=$GOOGLE_WEB_CLIENT_ID}
OUT=spiewnik-$VN-vc$VC-unsigned.aab
cp app/build/outputs/bundle/release/app-release.aab "$OUT"; ls -la "$OUT"; sha256sum "$OUT"
