// Work only on the rows already visible to this staff member. Never reorder or hide the main queue.
export function findWork(rows, query) {
  const words = query.toLowerCase().trim().split(/\s+/)
  if (words.join('').length < 2) return []
  return rows
    .filter((r) => {
      const text = [
        r.patientName,
        r.name,
        r.dibiaId,
        r.identifier,
        r.visitNo,
        r.admission?.ward,
        r.admission?.bed,
        r.procedure,
        r.theatre,
        r.prescriber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return words.every((word) => text.includes(word))
    })
    .slice(0, 8)
}
