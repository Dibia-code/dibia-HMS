# One facility offline · prototype design

## What staff see

The nurse saves observations on an approved phone. A doctor assigned to that patient sees the update and a local alert within a minute if the devices are reachable. The sender distinguishes saved here, delivered nearby and confirmed by server. A nearby acknowledgement never removes an unsent server change. A critical alert stays on the worklist until a clinician acknowledges it.

## How a change travels

1. Store an immutable operation ID, author, assigned recipient, base revision, timestamp and change together in encrypted local storage. Only a device approved by the same facility with a current offline lease may send or receive. Start with fictional vitals. Never infer trust from a network name or Bluetooth address.
2. Prefer authenticated local Wi-Fi over a router or hotspot without internet. Discover using short-lived opaque service identifiers. If Wi-Fi fails, use Bluetooth Low Energy with negotiated chunk size, sequence numbers and acknowledgements. Allow parallel paths for urgent text. Queue images until Wi-Fi or internet returns.
3. Use platform TLS with mutual authentication on Wi-Fi and audited end-to-end encryption for recipient envelopes on both paths. Bind the signed envelope to facility, sender, recipient, operation ID, expiration and payload. A relay forwards ciphertext only, with a short expiry, bounded hops and deduplication. No patient data in discovery, device names, notifications or logs. Enrolment and certificate renewal need a connection.
4. Reject expired leases, known revoked devices and mismatched facilities. Replicate signed revocation updates first. An isolated device cannot learn a new revocation instantly. Stop sharing when its lease expires. At reconnection verify status before upload and wipe revoked device data.
5. Keep both versions on conflict and require review. Submit each original operation ID to the central ledger under the original author once online. Server acknowledgements alone clear pending changes. Never treat local payment or stock status as final.

## Physical acceptance test

Use two Android phones and an iPhone. Test Bluetooth with Wi-Fi and internet disabled, then repeat on a hotspot without internet. Time creation to doctor display, interrupt a transfer, relay through the third device and reconnect all three. Verify exactly one server event. Test revocation, wrong hospital, expired lease and simultaneous edits. Record failures and OS versions. Android nearby-device permissions and background limits, iOS local-network permission and Bluetooth background throttling, range, walls and battery saving can prevent delivery. Offer foreground retry and direct clinical escalation if an urgent alert remains unconfirmed. Browsers cannot participate.

The first software test uses generated device identities and an in-memory transport. Real radios, native trust storage, app signing and timed hardware acceptance remain separate gates.
