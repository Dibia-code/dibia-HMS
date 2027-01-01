/* global __BUILD_ID__ */
import { useEffect } from 'react'

// Only the signed-out landing page may activate an update or refresh this tab.
// Keep the offline shell intact when the network or a new installation fails.
export function useCareUpdates(safe) {
  useEffect(() => {
    if (!import.meta.env.PROD || !safe) return
    let active = true
    let checking = false
    const workers = navigator.serviceWorker
    const ready = () => active && navigator.onLine && document.visibilityState === 'visible'
    const check = async () => {
      if (!ready() || checking) return
      checking = true
      try {
        const registration = workers && await workers.register('/sw.js', { updateViaCache: 'none' }).catch(() => null)
        if (!ready()) return
        const response = await fetch('/build-info.json?check=' + Date.now(), { cache: 'no-store' })
        const latest = response.ok && (await response.json()).buildId
        if (!ready() || !latest || latest === __BUILD_ID__) return
        if (registration) {
          await registration.update()
          if (!ready()) return
          const worker = registration.installing || registration.waiting
          if (worker) {
            await new Promise((resolve) => {
              const done = () => {
                clearTimeout(timer)
                worker.removeEventListener('statechange', changed)
                resolve()
              }
              const changed = () => {
                if (worker.state === 'installed' && ready()) worker.postMessage({ type: 'SKIP_WAITING' })
                if (worker.state === 'activated' || worker.state === 'redundant') done()
              }
              const timer = setTimeout(done, 30000)
              worker.addEventListener('statechange', changed)
              changed()
            })
            if (worker.state !== 'activated') return
          }
        }
        if (!ready()) return
        const key = 'dibia-care-refresh'
        if (sessionStorage.getItem(key) === latest) return
        sessionStorage.setItem(key, latest)
        window.location.reload()
      } catch {
        // Retry quietly on reconnect or the next foreground check.
      } finally {
        checking = false
      }
    }
    check()
    const interval = setInterval(check, 300000)
    window.addEventListener('online', check)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      active = false
      clearInterval(interval)
      window.removeEventListener('online', check)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [safe])
}
