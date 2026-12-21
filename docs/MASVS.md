# Android training security review

Preliminary gap register, not certification. Training data only. Recheck the packaged binary on hardware before clinical use.

| OWASP MASVS group | Implemented | Open verification or change |
|---|---|---|
| STORAGE | SQLCipher required for the fictional form, Android backup disabled, secure window flag | Verify database, keyboard, thumbnails, logs, crash traces and transfers on device. Test reinstall and deletion. |
| CRYPTO | Per-install random database key stored through SecureStore | Verify hardware protection, key disposal and failure recovery on target Android versions. |
| AUTH | Staging account and tenant check, lock on background and after five minutes | No clinical access. Add signed device leases, biometric or PIN unlock, remote wipe and revocation checks. Confirm cookie clearance and server session invalidation. |
| NETWORK | Staging HTTPS host and two paths only in the Android networking client. Redirects disabled. Health check verifies London project before login. | Capture device traffic and verify denial of other hosts. Device-approved certificate trust and rotation pending. |
| PLATFORM | No store or OTA deployment. Android screenshot protection requested. | Inspect merged permissions, exported components, overlay and accessibility risks. |
| CODE | Type checks, security workflow, fixed Android application ID | Review native dependencies, test upgrade failure and verify signing on hardware. |
| RESILIENCE | Disposable training signature only | Root detection, tampering response and supported-device policy pending. |
| PRIVACY | Training label, sample identifiers, local simulation without Firebase | Verify telemetry absence, deletion schedule and account isolation on a shared handset. |

## Scope

A training login demonstrates server authentication. The app discards the returned session data and limits the demo to fictional drafts. There is no authenticated clinical sync. Do not interpret its local sign-out as remote session revocation. Uninstalling deletes local drafts. Release signing remains with the owner.
