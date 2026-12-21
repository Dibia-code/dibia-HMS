# Staging notifications

The training APK displays simulated alerts inside the app. There is no Firebase SDK or project configuration in this build. No alert is sent to another phone. Tapping the simulation never acknowledges a result.

## Owner setup for a future build

1. Create a new Google Cloud / Firebase project for staging only, with a unique project ID and distinct IAM membership. Stay on Spark without a billing account. Stop if the console asks for a card or paid feature. Leave Google Analytics off. Never add a staging app to the production Firebase project.
2. Register the Android package `app.dibia.training`. Keep the generated app configuration outside Git in protected staging build storage. Record the staging project ID, sender ID and app ID for environment checks. A disposable APK certificate will change on each build. Do not register a release key. FCM alone does not need a production signing certificate.
3. Enable only Firebase Cloud Messaging HTTP v1. Do not enable Analytics, Crashlytics, Firestore, Realtime Database, Storage, export or message analytics. Restrict administrators and audit access.
4. Give a dedicated staging sender identity only cloudmessaging.messages.create in this project. Prefer short-lived OAuth credentials through workload identity. If unavailable, review the secret storage plan before generating a credential. Only the staging API may obtain a sender token. Never put a service-account file, private key or access token in an app, GitHub artifact, log or chat.
5. For future iOS testing register a separate staging app, configure the push capability and supply staging APNs credentials through the Firebase console. Confirm any Apple account costs before proceeding.

## Before enabling delivery

- Compare the app project, package and sender against explicit staging values. Fail closed if any are absent or disagree. Do the same for the server identity and target project. Do not fall back to production defaults.
- Bind each FCM token to an approved device, hospital, signed-in staff member and session. Remove on sign-out, revocation, reassignment or invalid registration. Confirm token rotation cannot delete a newer registration.
- Request notification permission after explaining the purpose. Use only the fixed templates in backend/src/shared/alerts.js. No patient fields, clinical details, IDs, links, topics or custom payloads. Keep alerts actionable inside Dibia until a staff member acknowledges them.
- Test with two staging devices and invented events. Check background, locked, offline, expired session and denied permission states. Confirm no clinical data enters delivery logs. Only then enable the staging sender. Roll back by disabling it and revoking its identity.
