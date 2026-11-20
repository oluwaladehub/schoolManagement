import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('./auth-errors.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { authMessage, isExpiredSession } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)
const timeoutSource = await readFile(new URL('./auth-timeout.ts', import.meta.url), 'utf8')
const timeoutCompiled = ts.transpileModule(timeoutSource, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { withAuthTimeout } = await import(`data:text/javascript;base64,${Buffer.from(timeoutCompiled).toString('base64')}`)

test('a stalled session check times out with an actionable error', async () => {
  await assert.rejects(withAuthTimeout(new Promise(() => {}), 10), error => {
    assert.equal(error.name, 'AuthTimeoutError')
    assert.match(authMessage(error), /took too long/)
    return true
  })
})

test('session checks preserve successful responses and real failures', async () => {
  assert.deepEqual(await withAuthTimeout(Promise.resolve({ role: 'admin' }), 100), { role: 'admin' })
  const error = new Error('Request failed')
  await assert.rejects(withAuthTimeout(Promise.reject(error), 100), failure => failure === error)
})

test('expired or revoked sessions require signing in again', () => {
  for (const error of [{ status: 401 }, { name: 'AuthSessionMissingError' }, { code: 'refresh_token_not_found' }, { code: 'session_expired' }, { code: 'user_banned' }]) {
    assert.equal(isExpiredSession(error), true)
    assert.match(authMessage(error), /sign in again/)
  }
})

test('network errors allow retry without claiming the session expired', () => {
  const error = { name: 'AuthRetryableFetchError', message: 'Failed to fetch' }
  assert.equal(isExpiredSession(error), false)
  assert.match(authMessage(error), /internet connection/)
  assert.equal(isExpiredSession({ status: 503 }), false)
})

test('login failures give actionable feedback without exposing server details', () => {
  assert.match(authMessage({ code: 'invalid_credentials' }), /email or password is incorrect/)
  assert.match(authMessage({ status: 429 }), /wait a few minutes/)
  assert.match(authMessage({ code: 'same_password' }), /different/)
  assert.match(authMessage({ code: 'weak_password' }), /stronger password/)
  assert.doesNotMatch(authMessage({ message: 'internal server secret' }), /secret/)
  assert.match(authMessage(null), /try again/)
})
