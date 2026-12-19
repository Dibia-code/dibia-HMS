import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useSyncEngine } from '@/data/RepositoryContext'
import { requestWard } from './wardData'
import { deliverWardReminders, dueReminderKeys } from './wardTiming'
import { activeOrders } from '../../../../backend/src/ward-chart.js'

export function useWard(visitId) {
  const { user } = useAuth()
  const { remote } = useSyncEngine()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [clock, setClock] = useState(Date.now)
  const generation = useRef(0)
  const offset = useRef(0)
  const path = visitId ? '?visit=' + encodeURIComponent(visitId) : ''
  const refresh = useCallback(async () => {
    const current = ++generation.current
    try {
      const result = await requestWard(remote, user, path)
      if (current !== generation.current) return false
      const localTime = Date.now()
      offset.current = Date.parse(result.serverTime) - localTime
      setClock(localTime + offset.current)
      setData(result)
      setError('')
      setLive(true)
      return true
    } catch (err) {
      if (current !== generation.current) return false
      if (err.status === 401 || err.status === 403) setData(null)
      setLive(false)
      setError(err.message)
      return false
    }
  }, [remote, user, path])

  useEffect(() => {
    refresh()
    const reads = setInterval(refresh, 10000)
    const timer = setInterval(() => setClock(Date.now() + offset.current), 1000)
    function invalidate() { generation.current++ }
    function offline() {
      invalidate()
      setLive(false)
      setError('Connection interrupted. Refresh the chart after reconnecting.')
    }
    window.addEventListener('online', refresh)
    window.addEventListener('offline', offline)
    return () => {
      invalidate()
      clearInterval(reads)
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', offline)
    }
  }, [refresh])
  return {
    data, error, refresh, clock, live: live && clock - Date.parse(data?.serverTime) <= 15000,
    write: (path, body) => requestWard(remote, user, path, body),
  }
}

export function useWardNotifications(data, live, user) {
  const [enabled, setEnabled] = useState(false)
  const [feedback, setFeedback] = useState('')
  const supported = 'Notification' in window && Boolean(navigator.locks)
  const key = `dibia.ward.reminders.${user.hospitalId}.${user.userId}`

  async function optIn() {
    try {
      if (enabled) {
        setEnabled(false)
        setFeedback('Device reminders are off.')
        return
      }
      const permission = await Notification.requestPermission()
      setEnabled(permission === 'granted')
      setFeedback(permission === 'granted' ? 'Device reminders are on while this worklist is open.' : 'Device reminders are unavailable. Check this worklist for due doses.')
    } catch {
      setFeedback('Device reminders are unavailable. Check this worklist for due doses.')
    }
  }

  useEffect(() => {
    if (!enabled || !live || !data?.medicationEnabled || Notification.permission !== 'granted' || !navigator.onLine) return
    const now = Date.parse(data.serverTime)
    const ids = dueReminderKeys(data.charts, activeOrders, now)
    if (!ids.length) return
    let current = true
    navigator.locks.request(key, async () => {
      if (!current || !navigator.onLine) return
      await deliverWardReminders({ storage: localStorage, key, ids, now, show: async () => {
        const registration = await navigator.serviceWorker?.getRegistration()
        if (!current || !navigator.onLine) throw new Error('Worklist is stale')
        const title = 'Hospital worklist'
        const options = { body: 'A task is due. Open Dibia HMS to review your worklist.', tag: 'dibia-ward-task' }
        if (registration) await registration.showNotification(title, options)
        else new Notification(title, options)
      } })
    }).catch(() => {
      if (current) setFeedback('Device reminders are unavailable. Check this worklist for due doses.')
    })
    return () => { current = false }
  }, [data, enabled, key, live])
  return { enabled, optIn, supported, feedback }
}
