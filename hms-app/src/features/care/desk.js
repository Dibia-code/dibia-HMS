// Only fictional stock in a browser rehearsal. No patient names, phone numbers or locations.
import { openDB } from 'idb'
const stock = Array.from({ length: 12 }, (_, i) => 'TEST-' + (1001 + i))
const database = () =>
  openDB('dibia-test-front-desk', 1, {
    upgrade(db) {
      db.createObjectStore('desks')
    },
  })
export const emptyDesk = () => ({ assigned: {}, requests: [], events: [] })
export function changeDesk(data, op, client, actor, code, now = Date.now()) {
  const assigned = { ...data.assigned }
  let requests = data.requests.filter((r) => r.until > now)
  const current = stock.find((id) => assigned[id] === client)
  if (!client || !actor) throw Error('Select a verified client.')
  if (op === 'issue') {
    if (current || !stock.includes(code) || assigned[code])
      throw Error('Check the card. It is unknown or already assigned.')
    assigned[code] = client
  } else if (op === 'report') {
    if (!current || current !== code) throw Error('Card status changed. Check again.')
    assigned[current] = 'BLOCKED'
  } else if (op === 'request') {
    if (!requests.some((r) => r.client === client)) requests.push({ client, until: now + 900000 })
    else return { ...data, requests }
  } else if (op === 'cancel' || op === 'review') {
    requests = requests.filter((r) => r.client !== client)
  } else throw Error('Unknown action')
  return { assigned, requests, events: [...data.events.slice(-99), { op, client, actor, code, now }] }
}
export async function desk(key, op, client, actor, code) {
  const db = await database()
  try {
    const tx = db.transaction('desks', op ? 'readwrite' : 'readonly')
    let data = (await tx.store.get(key)) || emptyDesk()
    if (op) {
      data = changeDesk(data, op, client, actor, code)
      await tx.store.put(data, key)
    }
    await tx.done
    return {
      card: stock.find((id) => data.assigned[id] === client),
      available: stock.filter((id) => !data.assigned[id]),
      requests: data.requests.filter((r) => r.until > Date.now()),
    }
  } finally {
    db.close()
  }
}
