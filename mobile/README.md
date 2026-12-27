# Ceylon Saga Android preview

This Capacitor project packages the web release from the parent directory. Use the android worktree. Merge main into android to pick up future web releases, then sync again. The web publishing pipeline stays in the main worktree.

## Build on Windows

Install Node 20+, JDK 21 and the Android SDK with platform 35. Set JAVA_HOME to JDK 21 in your build shell and ANDROID_HOME to your SDK. From mobile run

```powershell
npm ci
npm run sync
Set-Location android
.\gradlew.bat assembleDebug
```

The debug APK is in android/app/build/outputs/apk/debug/app-debug.apk. For Android Studio use npm run android from mobile and select JDK 21 as the Gradle JDK.

## Scope

The app serves packaged files locally using the game's approved HTTPS hostname. No remote server URL is configured. Supabase sign-in, saves and the Supabase client script require internet. The preview uses the production backend, so use a test account. Developer tools, SQL and server functions are excluded. Do not commit generated web copies or signing keys.

Phase 1 uses the desktop interface in landscape. Touch-specific commands and native Google sign-in redirects still need integration and device testing. This debug APK is for testing, not a store release.
