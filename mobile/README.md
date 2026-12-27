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

## Touch controls

- Drag one finger on the map to pan. Pinch with two fingers to zoom.
- Tap a unit to select it. Double-tap the same unit to select that type.
- Hold for 380 ms until the gold square appears, then drag to box-select.
- Tap ground to move selected troops or tap an enemy to attack. Hold and release on empty ground to deselect.
- Tap a building to select it. Hold and release on the village map to cancel placement.

The Android-only touch adapter uses the bundled game's existing pointer handlers. Retest village, mission and raid input after updating the shared game. Native Google sign-in redirects and full mobile UI adaptation still need work.

## Mobile interface

The mobile-only layout is in interface.css and interface.js. Use the four-square Kingdom button for Alliance, Global rankings and Raid log. Swipe across the building tray to see more actions. Rotate and Cancel appear during placement. The campaign list, army planner, marketplace, settings and chat are sized for landscape screens. The keyboard may reduce the available height, so allow forms to scroll.

Run npm run sync after editing these files. Changes to generated www or native public assets are overwritten during sync.

## Android rendering and memory

Run npm ci with development dependencies before npm run sync. The staging step uses sharp on the build machine to extract bundled textures and cap their longest edge at 1024 pixels. It also shares rig geometry across matching troops while preserving individual skeletons. If a new web bundle changes a rendering hook, review optimize.mjs before rebuilding.

Fresh installs start on Medium. Low, Medium and High cap the main 3D buffer at 0.6, 1.1 and 2 million pixels respectively. The UI stays at native resolution. Main canvas MSAA is off and High uses a 2048 shadow map. Test a crowded village and expedition on hardware to assess frame pacing and memory pressure.
Android Settings > Performance profiler enables a session-only overlay. Counts and CPU render submission times average over roughly 600 ms. GPU scene samples include shadows and exclude the separate unit outline passes. N/A indicates unavailable GPU timing. Frame time also includes simulation and waiting for display refresh.

## Android buildings

The Android staging step derives indexed meshes for all 17 building variants from the release assets. It simplifies each mesh with UVs and normals as attributes, resizes the original color, normal and material maps, and retains the game factories for placement, upgrades, portraits and animation. The ballista retains separate moving parts. Review the loader guards and part count in optimize.mjs when updating the release bundle. Meshoptimizer runs during packaging only.

## Android units

During staging, units.mjs reduces characters, mounts, creatures and weapons with meshoptimizer. Budgets are per mesh, so mounted totals include both bodies and a weapon. The packaged geometry uses original vertex UVs, normals, bone indices and weights. The animation data and attachment logic stay in the release scripts. The optimizer runs on the build machine. After a release update, check the printed counts and preview idle, movement, work and combat poses before shipping.

The Android Royal Palace for levels 1 and 2 uses Mobile_Source/Buildings/RoyalPalace.glb. Staging reads the workspace Mobile_Source folder first, then the branch copy under mobile/Mobile_Source for standalone builds. Keep the branch copy in sync when replacing the source. The GLB uses one indexed mesh and an embedded base color map. Staging scales it to 13.6 world units wide and preserves its triangle count.
