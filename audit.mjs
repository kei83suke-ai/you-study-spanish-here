// Pure in-memory checks. Never include cell contents in errors or reports.
export const columns = ['Part of speech', 'Español', 'English', 'Category', 'Level']
const levels = ['A1','A2','B1','B2','C1','C2']

export function audit([header, ...rows], expected = 15665) {
  if (JSON.stringify(header) !== JSON.stringify(columns)) throw Error('Header mismatch')
  if (rows.length !== expected) throw Error('Row count mismatch')
  const counts = Object.fromEntries(levels.map(level => [level, 0]))
  const groups = [[1], [2], [0,1], [0,1,2], [0,1,2,3,4]]
  const indexes = groups.map(() => new Map())
  const parts = new Set()
  const categories = new Set()
  for (const [i, row] of rows.entries()) {
    if (!Array.isArray(row) || row.length !== columns.length ||
        Array.from(row).some(x => typeof x !== 'string' || !x.trim() || x !== x.trim() || /[\x00-\x1f]/.test(x)) ||
        !levels.includes(row[4]) || !/^[^/]+ \/ [^/]+$/.test(row[3])) {
      throw Error('Invalid row ' + (i+2))
    }
    counts[row[4]]++
    parts.add(row[0])
    categories.add(row[3])
    const values = row.map(x => x.normalize('NFC').toLowerCase())
    groups.forEach((fields,j) => {
      const key = JSON.stringify(fields.map(f => values[f]))
      const index = indexes[j]
      index.set(key, (index.get(key) ?? 0) + 1)
    })
  }
  const collisions = Object.fromEntries(groups.map((fields,j) =>
    [fields.join(','), [...indexes[j].values()].filter(n => n > 1).length]))
  if (collisions['0,1,2,3,4']) throw Error('Duplicate rows')
  return {counts, parts:parts.size, categories:categories.size, collisions}
}
