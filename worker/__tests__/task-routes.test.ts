// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy, unstable_splitSqlQuery as splitSqlQuery } from 'wrangler'
import type { CreateTaskData, ProgressTask } from '../../src/models/task'
import { createDatabase, createSession, createTask, createUser } from '../db/queries'
import app from '../index'

const platform = await getPlatformProxy<{ DB: D1Database }>({ persist: false, remoteBindings: false })
const { env } = platform

const progress = { title: 'Read', type: 'progress', targetValue: 100, unit: 'pages' } satisfies CreateTaskData

async function signIn() {
  const db = createDatabase(env.DB)
  const twitchId = crypto.randomUUID()
  const user = await createUser(db, { twitchId, displayName: 'Reader' })
  const session = await createSession(db, user.id)
  const cookie = `session=${session}`
  return { db, cookie, user }
}

describe('task routes', () => {
  beforeAll(async () => {
    const files = await readdir('drizzle/migrations')
    const migrations = files.filter((file) => file.endsWith('.sql')).toSorted()
    const reads = migrations.map(async (file) => {
      const path = `drizzle/migrations/${file}`
      return readFile(path, 'utf8')
    })
    const sql = await Promise.all(reads)
    const statements = sql.flatMap((source) => splitSqlQuery(source)).map((query) => env.DB.prepare(query))
    await env.DB.batch(statements)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  afterAll(async () => {
    await platform.dispose()
  })

  it('blocks listing and creating tasks when the session belongs to another user', async () => {
    const { cookie, user } = await signIn()
    const previous = await signIn()
    const headers = { cookie, 'X-Tracker-Owner': previous.user.id, 'Content-Type': 'application/json' }

    const list = await app.request('/api/tasks', { headers }, env)

    expect.soft(list.status).toBe(401)

    const body = JSON.stringify(progress)
    const create = await app.request('/api/tasks', { method: 'POST', headers, body }, env)

    expect.soft(create.status).toBe(401)

    const matching = { cookie, 'X-Tracker-Owner': user.id }
    const current = await app.request('/api/tasks', { headers: matching }, env)

    expect(current.status).toBe(200)
    await expect(current.json()).resolves.toStrictEqual([])
  })

  it('decodes a daily completion date only once before deletion', async () => {
    const { db, cookie, user } = await signIn()
    const task = await createTask(db, user.id, { type: 'daily', title: 'Read', targetDays: 10 })
    const path = `/api/tasks/${task.id}/daily-completions`
    const headers = { cookie, 'Content-Type': 'application/json' }
    const body = JSON.stringify({ date: '2026-01-15' })
    const created = await app.request(path, { method: 'POST', headers, body }, env)

    expect(created.status).toBe(200)

    const invalid = await app.request(`${path}/2026%252D01-15`, { method: 'DELETE', headers }, env)

    expect(invalid.status).toBe(400)

    const removed = await app.request(`${path}/2026-01-15`, { method: 'DELETE', headers }, env)

    expect(removed.status).toBe(200)
    await expect(removed.json()).resolves.toMatchObject({ completedDates: [] })
  })

  it('rejects future progress dates', async () => {
    const { db, cookie, user } = await signIn()
    const task = await createTask(db, user.id, progress)
    const path = `/api/tasks/${task.id}/completions`
    const headers = { cookie, 'Content-Type': 'application/json' }
    const body = JSON.stringify({ value: 5, date: '2099-01-15' })

    const response = await app.request(path, { method: 'POST', headers, body }, env)

    expect(response.status).toBe(400)
  })

  it('corrects progress in place and keeps omitted fields and other entries', async () => {
    const { db, cookie, user } = await signIn()
    const task = await createTask(db, user.id, progress)
    const path = `/api/tasks/${task.id}/completions`
    const headers = { cookie, 'Content-Type': 'application/json' }
    const body = JSON.stringify({ value: 5 })
    const created = await app.request(path, { method: 'POST', headers, body }, env)
    const { completedValues: [entry] } = await created.json<ProgressTask>()
    const second = JSON.stringify({ value: 4 })
    await app.request(path, { method: 'POST', headers, body: second }, env)
    const url = `${path}/${entry.id}`
    const date = '2026-01-03'
    const corrected = await app.request(url, { method: 'PATCH', headers, body: JSON.stringify({ date }) }, env)
    const expected = { ...entry, date: '2026-01-03T12:00:00.000Z' }
    const dated = await corrected.json<ProgressTask>()

    expect(dated.currentValue).toBe(9)
    expect(dated.completedValues).toContainEqual(expected)

    const changed = await app.request(url, { method: 'PATCH', headers, body: JSON.stringify({ value: 7 }) }, env)
    const result = await changed.json<ProgressTask>()

    expect(result.currentValue).toBe(11)
    expect(result.completedValues).toHaveLength(2)
    expect(result.completedValues).toContainEqual({ ...expected, value: 7 })
  })

  it('rejects invalid patches and entries outside the signed-in task', async () => {
    const { db, cookie, user } = await signIn()
    const visitor = await signIn()
    const task = await createTask(db, user.id, progress)
    const other = await createTask(db, user.id, progress)
    const path = `/api/tasks/${task.id}/completions`
    const headers = { cookie, 'Content-Type': 'application/json' }
    const body = JSON.stringify({ value: 5 })
    const created = await app.request(path, { method: 'POST', headers, body }, env)
    const { completedValues } = await created.json<ProgressTask>()
    const [{ id }] = completedValues
    const url = `${path}/${id}`
    const patch = { method: 'PATCH', headers, body: JSON.stringify({ value: 8, date: '2026-01-01' }) }
    const malformed = await app.request(`${path}/${id}e0`, patch, env)

    expect(malformed.status).toBe(400)

    const foreign = { ...patch, headers: { ...headers, cookie: visitor.cookie } }
    const denied = await app.request(url, foreign, env)

    expect(denied.status).toBe(404)

    const wrong = await app.request(`/api/tasks/${other.id}/completions/${id}`, patch, env)

    expect(wrong.status).toBe(404)

    const invalid = [{}, { value: 0 }, { date: '2099-01-01' }, { date: '2026-02-29' }, { value: 8, taskId: other.id }]
    const requests = invalid.map(async input => app.request(url, { ...patch, body: JSON.stringify(input) }, env))
    const responses = await Promise.all(requests)

    const statuses = responses.map(response => response.status)

    expect(statuses).toStrictEqual([400, 400, 400, 400, 400])

    const unchanged = await app.request(`/api/tasks/${task.id}`, { headers }, env)

    await expect(unchanged.json()).resolves.toMatchObject({ currentValue: 5, completedValues })

    const changed = await app.request(url, patch, env)

    await expect(changed.json()).resolves.toMatchObject({
      currentValue: 8, completedValues: [{ id, value: 8, date: '2026-01-01T12:00:00.000Z' }],
    })
  })

  it('subtracts a deleted entry only once and keeps the remaining progress', async () => {
    const { db, cookie, user } = await signIn()
    const task = await createTask(db, user.id, progress)
    const path = `/api/tasks/${task.id}/completions`
    const headers = { cookie, 'Content-Type': 'application/json', 'X-Tracker-Owner': user.id }
    const first = JSON.stringify({ value: 5 })
    const second = JSON.stringify({ value: 7 })
    const created = await app.request(path, { method: 'POST', headers, body: first }, env)
    const { completedValues } = await created.json<ProgressTask>()
    const entry = `${path}/${completedValues[0].id}`
    const updated = await app.request(path, { method: 'POST', headers, body: second }, env)

    await expect(updated.json()).resolves.toMatchObject({ currentValue: 12 })

    const removed = await app.request(entry, { method: 'DELETE', headers }, env)

    expect(removed.status).toBe(200)

    const missing = await app.request(entry, { method: 'DELETE', headers }, env)

    expect(missing.status).toBe(404)

    const taskPath = `/api/tasks/${task.id}`
    const remaining = await app.request(taskPath, { headers }, env)

    await expect(remaining.json()).resolves.toMatchObject({
      currentValue: 7,
      completedValues: [{ value: 7 }],
    })
  })

  it.each([
    { input: { value: 5, date: '2026-01-15' }, expected: '2026-01-15T12:00:00.000Z' },
    { input: { value: 5 }, expected: '2026-02-02T18:35:12.123Z' },
  ])('records progress at $expected for $input', async ({ input, expected }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime('2026-02-02T18:35:12.123Z')
    const { db, cookie, user } = await signIn()
    const task = await createTask(db, user.id, progress)
    const path = `/api/tasks/${task.id}/completions`
    const headers = { cookie, 'Content-Type': 'application/json' }
    const body = JSON.stringify(input)

    const response = await app.request(path, { method: 'POST', headers, body }, env)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      currentValue: 5,
      completedValues: [{ value: 5, date: expected }],
    })
  })
})
