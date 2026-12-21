# Clinical access outside the facility

**Design awaiting approval.** Show the current access mode.

## Where normal access works

Web access to **all patient records, internal systems and facility workspaces** requires an approved device inside the facility. Require approval for native devices too. At facilities with Wi-Fi, verify the registered network through a trusted local verifier. A copied network name is insufficient. At facilities registered without Wi-Fi, check that the device is within the facility boundary only at sign-in and when opening a record. Never track continuously or retain coordinates. If presence cannot be established, protect cached records, preserve drafts and offer the remote access process. Never silently change modes.

**Outside the facility** keep the web workspace locked. Offer **Open or install Dibia**. A verified app link opens the installed native app or a trusted platform-specific install page. The OS requires confirmation. Pass no patient identifiers, passwords or session tokens. Reauthenticate and verify the device in the app. Installing the website as a PWA does not grant remote access.

## Who can work remotely

The facility sets the eligible roles and can disable remote access. Doctors switch their own access on or off. If blocked, show the policy and offer **Accept** or **Request a personal exception**. Only an administrator can grant a time-limited, logged exception. It cannot override patient revocation or expand the doctor’s current caseload.

Require registration consent and an active assignment. Recheck both online for every view and change. Record consent without a patient approval tap. Patients see everyone with access, receive notice of remote access and can revoke anyone after a care-impact warning. End revoked access immediately. Staff may request reinstatement without regaining access automatically.

## Clinical work and accountability

Sessions end after **30 minutes** and lock after **5 minutes idle**. Require a PIN or biometric and a one-time code at sign-in. Allow the same clinical work as on site, including notes, prescribing and orders. Enforce the same senior sign-offs and allergy, interaction and dose checks. For each prescription or order require fresh biometric verification or a fresh PIN, adding a single-use code when biometrics are unavailable. Block offline submission.

For sensitive results, including HIV and mental health, require a documented doctor reason and independent facility administrator approval for that result and session. No patient tap.

Log every view and change in patient-visible history. Mark changes **remote** in the record and audit log. Notify the patient by default and allow a doctor message. Keep previews generic. Flag unusual patterns to administrators, such as five distinct charts in 30 minutes overnight.

## Screens and research

**Protect sensitive screens only.** This includes the entire facility workspace, internal operations, sign-in and anyone else’s records. Allow screenshots and recording on explicitly safe screens such as public help. Watermark remote views with staff name, facility and time. Disable downloads, copying, printing and sharing.

Block screenshots and recording on protected Android windows. Prefer managed iPhones with capture restricted. iOS cannot reliably block ordinary screenshots per screen. For approved personal iPhones, mask sensitive content during recording, mirroring and app switching. Warn, lock and audit after a screenshot, which may already exist. Require managed devices for sensitive results. Device-wide management policies may also block safe screens. Websites cannot reliably block OS capture. Use managed-device restrictions where available. Device approval alone cannot prevent screenshots.

Research is separate. Release only reviewed, de-identified exports for a study with a recorded, validated ethics approval number. Never release identifiable records for research.
