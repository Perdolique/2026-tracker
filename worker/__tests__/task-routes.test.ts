// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy, unstable_splitSqlQuery as splitSqlQuery } from 'wrangler'
import type { CreateTaskData, ProgressTask } from '../../src/models/task'
import { createDatabase, createSession, createTask, createUser } from '../db/queries'
import app from '../index'

const platform = await getPlatformProxy<{ DB: D1Database }>({ persist: false, remoteBindings: false })
const { env } = platform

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

afterAll(async () => {
  await platform.dispose()
})

afterEach(() => {
  vi.useRealTimers()
})

const progress = { title: 'Read', type: 'progress', targetValue: 100, unit: 'pages' } satisfies CreateTaskData

async function signIn() {
  const db = createDatabase(env.DB)
  const twitchId = crypto.randomUUID()
  const user = await createUser(db, { twitchId, displayName: 'Reader' })
  const session = await createSession(db, user.id)
  const cookie = `session=${session}`
  return { db, cookie, user }
}

describe('Task routes', () => {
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
    await expect(current.json()).resolves.toEqual([])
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
