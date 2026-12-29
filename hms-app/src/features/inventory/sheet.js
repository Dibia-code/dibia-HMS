export function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted && char === '"' && text[index + 1] === '"') { cell += '"'; index += 1 }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell.trim()); cell = '' }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  row.push(cell.trim())
  if (row.some(Boolean)) rows.push(row)
  if (quoted) throw Error('Close the missing quotation mark in your CSV.')
  if (rows.length < 2) return []
  const headers = rows.shift().map((value) => value.replace(/^\uFEFF/, '').toLowerCase().replace(/[^a-z]/g, ''))
  if (!headers.includes('name') || !headers.includes('sellingprice')) throw Error('Include name and sellingPrice columns. Download the template for the correct headings.')
  if (new Set(headers).size !== headers.length || headers.includes('')) throw Error('Give each column a different heading.')
  return rows.map((values, i) => {
    if (values.length !== headers.length) throw Error(`Row ${i+2} has the wrong number of columns. Check commas.`)
    return Object.fromEntries(headers.map((header, index) => [header, values[index] || '']))
  })
}
export function reviewSheet(text, products) {
  const rows = parseCsv(text)
  if (!rows.length) throw Error('Add an item below the headings.')
  if (rows.length > 500) throw Error('Split the CSV into files of up to 500 items each.')
  const key = (name, strength) => [name, strength].join(' ').trim().toLowerCase().replace(/\s/g, '')
  const seen = new Set(products.map(p => key(p.name, p.strength)))
  return rows.map((item, index) => {
    const strength = [item.strength, item.strengthunit].filter(Boolean).join(' ')
    const id = key(item.name, strength)
    const errors = []
    if (!item.name) errors.push('Enter a name')
    if (seen.has(id)) errors.push('Name and strength already listed. Check existing stock before adding.')
    seen.add(id)
    for (const field of ['sellingprice','costprice','quantity']) {
      if (!item[field] && field !== 'sellingprice') continue
      if (!/^\d+(\.\d+)?$/.test(item[field] || '') || !Number.isFinite(+item[field])) errors.push('Check '+field)
    }
    if (item.form && !['solid','liquid','supply'].includes(item.form.toLowerCase())) errors.push('Use solid, liquid or supply')
    if (item.expirydate && (!/^\d{4}-\d{2}-\d{2}$/.test(item.expirydate) || !Number.isFinite(Date.parse(item.expirydate)) || new Date(item.expirydate).toISOString().slice(0,10) !== item.expirydate)) errors.push('Use a valid expiry date YYYY-MM-DD')
    for (const field of ['rx','controlled']) {
      if (item[field] && !/^(yes|no)$/i.test(item[field])) errors.push('Use yes or no for '+field)
    }
    return {item, strength, row:index+2, errors}
  })
}
