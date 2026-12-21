# Dibia Training

This screen preview has no server, patient records, device enrolment or credentials. Role switching previews navigation only. Never use the preview for clinical work.

Use Node 24 in this folder. Run `npm ci`, `node --test config.test.js`, `npm run check` and `npm run bundle`. The export is a JavaScript bundle. An installable Android build also requires the Android toolchain and signing. Keep signing material outside the repository. Use Expo Go only to view the screens.

Expo 58 provides the native project and bundler. React and React Native render the Android and iOS interface. TypeScript and React declarations provide build-time checks. The local shared package supplies role filtering. No analytics, cloud build service or third-party UI kit is required.

Before using real records, verify enrolment, device lock, revocation, encrypted persistence, offline recovery, background privacy and certificate trust in a native build. Measure the signed APK and startup time on target hardware.
Expo fingerprinting uses a scoped minimatch 11.0.19 override for security advisories affecting 10.2.6. Recheck this pin on SDK changes.

The nurse training form uses expo-sqlite with SQLCipher. Expo Crypto generates a random key and operation IDs. SecureStore holds the key on this device. The form stays locked without SQLCipher. fflate compresses changed fields before transport. No clinical upload endpoint is connected in this preview. Run `node --test *.test.js` for configuration and disposable SQLite checks.
Expo Audio plays the bundled urgent signal locally. Recording and background audio are disabled. The simulation stores only a pending flag for each training role.
Expo Screen Capture releases the Android secure window only on the standalone public help screen. Sign-in and all facility workspace screens stay protected.
