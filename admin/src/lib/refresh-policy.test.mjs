import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('./refresh-policy.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { refreshDelay, isAccessFailure } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)

test('healthy realtime connections avoid frequent fallback polling', () => {
  assert.equal(refreshDelay(true, 0), 300000)
  assert.equal(refreshDelay(false, 0), 30000)
})

test('failed refreshes back off and recover to the normal interval', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 100].map(failures => refreshDelay(false, failures)), [30000, 60000, 120000, 240000, 300000, 300000])
  assert.equal(refreshDelay(false, 0), 30000)
})

test('access revocation is distinct from temporary connection failures', () => {
  for (const failure of [{ code: '42501' }, { code: 'PGRST301' }, { status: 401 }]) assert.equal(isAccessFailure(failure), true)
  for (const failure of [new TypeError('Failed to fetch'), { status: 503 }, null]) assert.equal(isAccessFailure(failure), false)
})
