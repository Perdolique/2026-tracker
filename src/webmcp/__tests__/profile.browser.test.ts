import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { http, HttpResponse, type PathParams } from 'msw'
import { render } from 'vitest-browser-vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth-store'
import { getMockTasksStorage, createMockProgressTask, setMockTasks, startMockServer, stopMockServer } from '@/test-utils/api-mocks'
import { createTestI18n } from '@/test-utils/i18n'
import UserProfileView from '@/views/UserProfileView.vue'
import type { TrackerTool } from '../registry'

interface RegisteredTool {
  name: string
  execute: TrackerTool['execute']
  naturalLanguageProperties: object
}

const delayedVisit = Promise.withResolvers<boolean>()
const releaseVisit = Promise.withResolvers<boolean>()

beforeAll(async () => {
  const user = { id: 'test-user-1', displayName: 'Test User' }
  await startMockServer(
    http.post<PathParams, { value: number; date?: string }>('*/api/tasks/:id/completions', async ({ params, request }) => {
      if (request.headers.get('X-Tracker-Owner') !== 'test-user-1') {
        return new HttpResponse(null, { status: 401 })
      }
      const mockTasksStorage = getMockTasksStorage()
      const task = mockTasksStorage.find(item => item.id === params.id)
      if (task?.type !== 'progress') {
        return HttpResponse.json({ error: 'Task not found' }, { status: 404 })
      }
      const { date, value } = await request.json()
      const recorded = date === undefined ? new Date().toISOString() : `${date}T12:00:00.000Z`
      task.completedValues.push({ id: task.completedValues.length + 1, date: recorded, value })
      task.currentValue += value
      setMockTasks(mockTasksStorage)
      return HttpResponse.json(task)
    }),

    http.patch('*/api/tasks/:id/completions/:entry', async ({ params, request }) => {
      const tasks = getMockTasksStorage()
      const task = tasks.find(item => item.id === params.id)
      if (task?.type !== 'progress' || request.headers.get('X-Tracker-Owner') !== user.id) {
        return new HttpResponse(null, { status: 404 })
      }
      const entry = task.completedValues.find(item => item.id === Number(params.entry))
      if (!entry) {
        return new HttpResponse(null, { status: 404 })
      }
      const changes = await request.json()
      expect(changes).toEqual({ date: '2026-05-28' })
      entry.date = '2026-05-28T12:00:00.000Z'
      setMockTasks(tasks)
      return HttpResponse.json(task)
    }),
    http.get('*/api/users/slow/profile', async () => {
      delayedVisit.resolve(true)
      await releaseVisit.promise
      return new HttpResponse(null, { status: 403 })
    }),
    http.get('*/api/users/:id/profile', ({ params }) => HttpResponse.json({
      user: { ...user, id: params.id },
      isOwner: params.id === user.id,
      tasks: getMockTasksStorage(),
    })),
  )
})
afterAll(stopMockServer)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('discovers tools only on the owner profile and revokes existing calls on navigation and logout', async () => {
  const tools = new Map<string, RegisteredTool>()
  vi.stubGlobal('toolManager', {
    registerTool(tool: RegisteredTool, { signal }: { signal: AbortSignal }) {
      tools.set(tool.name, tool)
      signal.addEventListener('abort', () => {
        tools.delete(tool.name)
      })
    },
  })
  const task = createMockProgressTask({ id: 'd415b60d-76af-4647-a5ae-57879d79fb9e', title: 'Steps', unit: 'steps' })
  setMockTasks([task])
  const history = createMemoryHistory()
  const router = createRouter({ history, routes: [{ path: '/user/:userId', component: UserProfileView }, { path: '/', redirect: '/user/visitor' }] })
  const pinia = createPinia()
  const i18n = createTestI18n()
  await router.push('/user/visitor')
  const screen = render(UserProfileView, { global: { plugins: [router, pinia, i18n] } })
  await expect.element(screen.getByText('Steps', { exact: true })).toBeVisible()
  expect(tools.size).toBe(0)

  await router.push('/user/test-user-1')
  await expect.poll(() => tools.size).toBe(11)
  expect([...tools.keys()].toSorted()).toEqual([
    'add_daily_completion', 'add_progress_value', 'create_task', 'delete_task', 'get_task',
    'list_tasks', 'remove_daily_completion', 'remove_progress_value', 'set_one_time_completion', 'update_progress_value', 'update_task',
  ])
  const add = tools.get('add_progress_value')
  expect(add).toMatchObject({
    naturalLanguageProperties: {
      inputSchema: { required: ['taskId', 'value'], additionalProperties: false },
      annotations: { effectHint: 'modifies' },
    },
  })
  if (!add) {
    throw new Error('Missing progress tool')
  }
  const input = { taskId: 'd415b60d-76af-4647-a5ae-57879d79fb9e', value: 123, date: '2026-05-29' }
  await expect(add.execute({ ...input, date: '2026-02-29' })).resolves.toMatchObject({ ok: false })
  await expect(add.execute({ ...input, date: '2099-01-01' })).resolves.toMatchObject({ ok: false })
  await expect(add.execute({ ...input, userId: 'visitor' })).resolves.toMatchObject({ ok: false })
  await expect(add.execute(input)).resolves.toMatchObject({ ok: true, data: { currentValue: 123 } })
  const read = tools.get('get_task')
  const remove = tools.get('delete_task')
  if (!read || !remove) {
    throw new Error('Missing task tools')
  }
  const lookup = { taskId: task.id }
  const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false)
  await expect(remove.execute(lookup)).resolves.toMatchObject({ ok: false })
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Steps'))
  await expect(read.execute(lookup)).resolves.toMatchObject({
    ok: true, data: { completedValues: [{ value: 123, date: '2026-05-29T12:00:00.000Z' }] },
  })
  await expect.element(screen.getByText(/123 \/ 1,?000 steps/u)).toBeVisible()
  const update = tools.get('update_progress_value')
  const edit = { taskId: task.id, completionId: 1 }
  await expect(update?.execute(edit)).resolves.toMatchObject({ ok: false })
  await expect(update?.execute({ ...edit, date: '2026-05-28' })).resolves.toMatchObject({ ok: true, data: { currentValue: 123 } })
  await screen.getByRole('button', { name: 'Task menu' }).click()
  await screen.getByRole('button', { name: 'Edit', exact: true }).click()
  await screen.getByRole('button', { name: 'Values (1)' }).click()
  await expect.element(screen.getByText('2026-05-28 12:00 — 123 steps')).toBeVisible()

  await expect(add.execute(input)).resolves.toMatchObject({ ok: false })
  await router.push('/user/slow')
  await delayedVisit.promise
  expect(tools.size).toBe(0)
  await expect(add.execute(input)).resolves.toMatchObject({ ok: false })
  await router.push('/user/test-user-1')
  await expect.poll(() => tools.size).toBe(11)
  releaseVisit.resolve(true)
  const refreshedRead = tools.get('get_task')
  await expect(refreshedRead?.execute(lookup)).resolves.toMatchObject({ ok: true })
  await expect.element(screen.getByRole('button', { name: 'Logout' })).toBeVisible()
  const auth = useAuthStore(pinia)
  auth.user = null
  expect(tools.size).toBe(0)
})
