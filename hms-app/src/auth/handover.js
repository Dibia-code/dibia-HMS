// A failed offline logout must never allow cookie-based restoration on this device.
export const handoverKey = 'dibia.hms.handover'
export function locked(storage = localStorage) {
  return Boolean(storage.getItem(handoverKey))
}
export function beginHandover(storage, sessionKey) {
  storage.setItem(handoverKey, crypto.randomUUID())
  storage.removeItem(sessionKey)
}
