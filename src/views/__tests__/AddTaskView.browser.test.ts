import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import AddTaskView from '../AddTaskView.vue'
import HomeView from '../HomeView.vue'
import { isProgressTask, isOneTimeTask, isDailyTask } from '@/models/task'

import {
  TEST_DATE,
  resetMockStorage,
  setMockTasks,
  getMockTasksStorage,
  startMockServer,
  stopMockServer,
  resetTaskIdCounter,
} from '@/test-utils/api-mocks'

import { createTestI18n } from '@/test-utils/i18n'

function createTestRouter() {
  return createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/', name: 'home', component: HomeView },
      { path: '/add', name: 'add-task', component: AddTaskView },
    ],
  })
}

describe('addTaskView', () => {
  beforeAll(async () => {
    // Mock system time to TEST_DATE at 12:00 UTC to avoid timezone issues
    vi.setSystemTime(new Date(`${TEST_DATE}T12:00:00.000Z`))
    await startMockServer()
  })

  beforeEach(() => {
    resetMockStorage()
    resetTaskIdCounter()
    setActivePinia(createPinia())
  })

  afterAll(async () => {
    try {
      await stopMockServer()
    } finally {
      vi.useRealTimers()
    }
  })

  it('should create a daily task', async () => {
    setMockTasks([])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/add')
    await router.isReady()

    const screen = await render(AddTaskView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByLabelText(/^Title$/iu)).toBeVisible()

    const titleInput = screen.getByLabelText(/^Title$/iu)
    await titleInput.fill('Run every day')

    const dailyButton = screen.getByText('Days', { exact: true })
    await dailyButton.click()

    await expect.element(screen.getByLabelText(/Target number of days/iu)).toBeVisible()

    const daysInput = screen.getByLabelText(/Target number of days/iu)
    await daysInput.fill('300')

    const submitButton = screen.getByText(/Create/iu)
    await submitButton.click()

    await expect.poll(getMockTasksStorage, { timeout: 2000 }).toHaveLength(1)

    const tasks = getMockTasksStorage()

    const createdTask = tasks.find((taskItem) => isDailyTask(taskItem))

    expect(createdTask?.title).toBe('Run every day')
    expect(createdTask?.type).toBe('daily')
    expect(createdTask?.targetDays).toBe(300)
    expect(createdTask?.completedDates).toStrictEqual([])
  })

  it('should create a progress task', async () => {
    setMockTasks([])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/add')
    await router.isReady()

    const screen = await render(AddTaskView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByLabelText(/^Title$/iu)).toBeVisible()

    const titleInput = screen.getByLabelText(/^Title$/iu)
    await titleInput.fill('Walk a million steps')

    const progressButton = screen.getByText('Progress')
    await progressButton.click()

    await expect.element(screen.getByLabelText(/Target value/iu)).toBeVisible()

    const targetInput = screen.getByLabelText(/Target value/iu)
    await targetInput.fill('1000000')

    const unitInput = screen.getByLabelText(/Unit of measurement/iu)
    await unitInput.fill('steps')

    const submitButton = screen.getByText(/Create/iu)
    await submitButton.click()

    await expect.poll(getMockTasksStorage, { timeout: 2000 }).toHaveLength(1)

    const tasks = getMockTasksStorage()

    const progressTasks = tasks.find((taskItem) => isProgressTask(taskItem))

    expect(progressTasks?.title).toBe('Walk a million steps')
    expect(progressTasks?.type).toBe('progress')
    expect(progressTasks?.targetValue).toBe(1_000_000)
    expect(progressTasks?.currentValue).toBe(0)
    expect(progressTasks?.unit).toBe('steps')
  })

  it('should create a one-time task', async () => {
    setMockTasks([])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/add')
    await router.isReady()

    const screen = await render(AddTaskView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByLabelText(/^Title$/iu)).toBeVisible()

    const titleInput = screen.getByLabelText(/^Title$/iu)
    await titleInput.fill('Buy a bicycle')

    const oneTimeButton = screen.getByText('One-time')
    await oneTimeButton.click()

    const submitButton = screen.getByText(/Create/iu)
    await submitButton.click()

    await expect.poll(getMockTasksStorage, { timeout: 2000 }).toHaveLength(1)

    const tasks = getMockTasksStorage()

    const oneTimeTask = tasks.find((taskItem) => isOneTimeTask(taskItem))

    expect(oneTimeTask?.title).toBe('Buy a bicycle')
    expect(oneTimeTask?.type).toBe('one-time')
    expect(oneTimeTask?.completedAt).toBeUndefined()
  })

  it('disables creation without a title', async () => {
    setMockTasks([])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/add')
    await router.isReady()

    const screen = await render(AddTaskView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByLabelText(/^Title$/iu)).toBeVisible()

    const oneTimeButton = screen.getByText('One-time')
    await oneTimeButton.click()

    await expect.element(screen.getByRole('button', { name: 'Create' })).toBeDisabled()
  })
})
