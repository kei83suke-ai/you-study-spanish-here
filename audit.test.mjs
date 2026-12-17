import test from 'node:test'
import assert from 'node:assert/strict'
import {audit, columns} from './audit.mjs'

const row = ['P','X','Y','M / N','C1']
const run = (...rows) => audit([columns,...rows], rows.length)
test('schema', () => {
  assert.throws(() => audit([[],row],1))
  assert.throws(() => audit([columns,row]))
  assert.throws(() => run([...row,'extra']))
  for (const [i,v] of [[0,' '],[1,null],[2,''],[3,'M'],[4,'C3']])
    assert.throws(() => run(row.with(i,v)), /Invalid row 2/)
})
test('duplicate normalization', () => {
  assert.throws(() => run(row.with(1,'É'),row.with(1,'e\u0301')), /Duplicate/)
})
test('homographs survive reordering', () => {
  const other = row.with(2,'Z')
  const result = run(row,other)
  assert.deepEqual(result,run(other,row))
  assert.equal(result.counts.C1,2)
  assert.equal(result.collisions['0,1'],1)
  assert.equal(result.collisions['0,1,2'],0)
})
