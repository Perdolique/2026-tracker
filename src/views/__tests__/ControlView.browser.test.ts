import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { api } from '@/api/client'
import { useTaskStore } from '@/stores/task-store'
import ControlView from '../ControlView.vue'
import HomeView from '../HomeView.vue'
import { type OneTimeTask, type DailyTask, type ProgressTask, isDailyTask, isProgressTask, isOneTimeTask } from '@/models/task'
import {
  TEST_DATE,
  createMockProgressTask,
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
      { path: '/control', name: 'control', component: ControlView },
    ],
  })
}

describe('controlView', () => {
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

  it('lets the user try again after the first task request fails', async () => {
    const task = createMockProgressTask()
    setMockTasks([task])
    const pinia = createPinia()
    const router = createTestRouter()
    const i18n = createTestI18n()
    await router.push('/control')
    const request = vi.spyOn(api, 'get').mockImplementationOnce(() => {
      throw new Error('Offline')
    })

    try {
      const screen = await render(ControlView, { global: { plugins: [router, pinia, i18n] } })
      await screen.getByRole('button', { name: 'Try again' }).click()

      await expect.element(screen.getByText(task.title)).toBeVisible()
    } finally {
      request.mockRestore()
    }
  })

  it('keeps the input after a failed check-in and drops a task removed during the session', async () => {
    const task = createMockProgressTask()
    setMockTasks([task])
    const pinia = createPinia()
    const store = useTaskStore(pinia)
    const router = createTestRouter()
    const i18n = createTestI18n()
    await router.push('/control')
    const screen = await render(ControlView, { global: { plugins: [router, pinia, i18n] } })

    await screen.getByTestId('checkin-yes').click()
    const input = screen.getByRole('spinbutton')
    await input.fill('80')
    setMockTasks([])
    await screen.getByRole('button', { name: 'Record' }).click()

    await expect.poll(() => store.error).toBe('errors.checkIn')
    await expect.element(input).toHaveValue(80)

    store.loadProfileTasks([])

    await expect.element(screen.getByText('No tasks for check-in!')).toBeVisible()
  })

  it('should complete one-time task when clicking "Yes"', async () => {
    const task: OneTimeTask = {
      id: 'test-task-1',
      title: 'Test task',
      type: 'one-time',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      checkInEnabled: true,
    }
    setMockTasks([task])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/control')
    await router.isReady()

    const screen = await render(ControlView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByText('Test task')).toBeVisible()

    const yesButton = screen.getByTestId('checkin-yes')
    const noButton = screen.getByTestId('checkin-no')

    await expect.element(yesButton).toBeVisible()
    await expect.element(noButton).toBeVisible()

    await yesButton.click()

    await expect.element(screen.getByText('All done!')).toBeVisible()

    const tasks = getMockTasksStorage()
    const oneTimeTasks = tasks.filter((taskItem) => isOneTimeTask(taskItem))
    const completedTask = oneTimeTasks.find((taskItem) => taskItem.id === 'test-task-1')

    expect(completedTask).toBeDefined()
    expect(completedTask?.completedAt).toBe(TEST_DATE)
  })

  it('should not change one-time task when clicking "No"', async () => {
    const task: OneTimeTask = {
      id: 'test-task-2',
      title: 'Test No button',
      type: 'one-time',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      checkInEnabled: true,
    }
    setMockTasks([task])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/control')
    await router.isReady()

    const screen = await render(ControlView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByText('Test No button')).toBeVisible()

    const noButton = screen.getByTestId('checkin-no')
    await noButton.click()

    await expect.element(screen.getByText('All done!')).toBeVisible()

    const tasks = getMockTasksStorage()
    const oneTimeTasks = tasks.filter((taskItem) => isOneTimeTask(taskItem))
    const unchangedTask = oneTimeTasks.find((taskItem) => taskItem.id === 'test-task-2')

    expect(unchangedTask).toBeDefined()
    expect(unchangedTask?.completedAt).toBeUndefined()
  })

  it('should handle multiple one-time tasks in sequence', async () => {
    const task1: OneTimeTask = {
      id: 'test-task-3',
      title: 'First task',
      type: 'one-time',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      checkInEnabled: true,
    }
    const task2: OneTimeTask = {
      id: 'test-task-4',
      title: 'Second task',
      type: 'one-time',
      createdAt: '2026-01-02',
      updatedAt: '2026-01-02',
      checkInEnabled: true,
    }
    setMockTasks([task1, task2])

    const router = createTestRouter()
    const pinia = createPinia()
    const i18n = createTestI18n()

    await router.push('/control')
    await router.isReady()

    const screen = await render(ControlView, {
      global: {
        plugins: [router, pinia, i18n],
      },
    })

    await expect.element(screen.getByText('First task')).toBeVisible()

    const yesButton1 = screen.getByTestId('checkin-yes')
    await yesButton1.click()

    await expect.element(screen.getByText('Second task')).toBeVisible()

    const noButton2 = screen.getByTestId('checkin-no')
    await noButton2.click()

    await expect.element(screen.getByText('All done!')).toBeVisible()

    const tasks = getMockTasksStorage()
    const oneTimeTasks = tasks.filter((taskItem) => isOneTimeTask(taskItem))
    const finalTask1 = oneTimeTasks.find((taskItem) => taskItem.id === 'test-task-3')
    const finalTask2 = oneTimeTasks.find((taskItem) => taskItem.id === 'test-task-4')

    expect(finalTask1?.completedAt).toBe(TEST_DATE)
    expect(finalTask2).toBeDefined()
    expect(finalTask2?.completedAt).toBeUndefined()
  })

  describe('daily tasks', () => {
    it('should add date to completedDates when clicking "Yes"', async () => {
      const task: DailyTask = {
        id: 'daily-1',
        title: 'Run every day',
        type: 'daily',
        targetDays: 100,
        completedDates: ['2025-01-01', '2025-01-02'],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      setMockTasks([task])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Run every day')).toBeVisible()

      const yesButton = screen.getByTestId('checkin-yes')
      await yesButton.click()

      await expect.element(screen.getByText('All done!')).toBeVisible()

      const tasks = getMockTasksStorage()
      const dailyTasks = tasks.filter((taskItem) => isDailyTask(taskItem))
      const completedTask = dailyTasks.find((taskItem) => taskItem.id === 'daily-1')

      expect(completedTask?.completedDates).toContain(TEST_DATE)
      expect(completedTask?.completedDates).toHaveLength(3)
    })

    it('should not change task when clicking "No"', async () => {
      const task: DailyTask = {
        id: 'daily-2',
        title: 'Read a book',
        type: 'daily',
        targetDays: 50,
        completedDates: ['2025-01-01'],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      setMockTasks([task])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Read a book')).toBeVisible()

      const noButton = screen.getByTestId('checkin-no')
      await noButton.click()

      await expect.element(screen.getByText('All done!')).toBeVisible()

      const tasks = getMockTasksStorage()
      const dailyTasks = tasks.filter((taskItem) => isDailyTask(taskItem))
      const unchangedTask = dailyTasks.find((taskItem) => taskItem.id === 'daily-2')

      expect(unchangedTask?.completedDates).toStrictEqual(['2025-01-01'])
    })

    it('should not show daily task that was already completed today', async () => {
      const taskAlreadyDone: DailyTask = {
        id: 'daily-4',
        title: 'Yoga',
        type: 'daily',
        targetDays: 100,
        completedDates: [TEST_DATE], // Already marked today
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      const taskNotDone: DailyTask = {
        id: 'daily-5',
        title: 'Meditation',
        type: 'daily',
        targetDays: 50,
        completedDates: ['2025-12-01'],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      setMockTasks([taskAlreadyDone, taskNotDone])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Meditation')).toBeVisible()
      expect(screen.container.innerHTML).not.toContain('Yoga')

      const tasks = getMockTasksStorage()
      const yogaTask = tasks.find((taskItem) => taskItem.id === 'daily-4')

      expect(yogaTask).toStrictEqual(taskAlreadyDone)
    })
  })

  describe('progress tasks', () => {
    it('should show value input after clicking "Yes"', async () => {
      const task: ProgressTask = {
        id: 'progress-1',
        title: 'Walk 1000000 steps',
        type: 'progress',
        completedValues: [],
        targetValue: 1_000_000,
        currentValue: 500_000,
        unit: 'steps',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      setMockTasks([task])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Walk 1000000 steps')).toBeVisible()

      const yesButton = screen.getByTestId('checkin-yes')
      await yesButton.click()

      await expect.element(screen.getByText(/How much steps today\?/iu)).toBeVisible()
    })

    it('should accumulate value when submitting progress', async () => {
      const task: ProgressTask = {
        id: 'progress-2',
        title: 'Save money',
        type: 'progress',
        completedValues: [],
        targetValue: 100_000,
        currentValue: 50_000,
        unit: '$',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      setMockTasks([task])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Save money')).toBeVisible()

      const yesButton = screen.getByTestId('checkin-yes')
      await yesButton.click()

      await expect.element(screen.getByText(/How much \$ today\?/iu)).toBeVisible()

      const input = screen.getByPlaceholder(/Enter amount of \$/iu)
      await input.fill('15000')

      const confirmButton = screen.getByText(/Record/iu)
      await confirmButton.click()

      await expect.element(screen.getByText('All done!')).toBeVisible()

      const tasks = getMockTasksStorage()
      const progressTasks = tasks.filter((taskItem) => isProgressTask(taskItem))
      const progressTask = progressTasks.find((taskItem) => taskItem.id === 'progress-2')

      expect(progressTask?.currentValue).toBe(65_000)
    })

    it('should not change task when clicking "Skip"', async () => {
      const task: ProgressTask = {
        id: 'progress-3',
        title: 'Run kilometers',
        type: 'progress',
        completedValues: [],
        targetValue: 500,
        currentValue: 200,
        unit: 'km',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }
      setMockTasks([task])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Run kilometers')).toBeVisible()

      const yesButton = screen.getByTestId('checkin-yes')
      await yesButton.click()

      await expect.element(screen.getByText(/How much km today\?/iu)).toBeVisible()

      const skipButton = screen.getByText(/Skip/iu)
      await skipButton.click()

      await expect.element(screen.getByText('All done!')).toBeVisible()

      const tasks = getMockTasksStorage()
      const progressTasks = tasks.filter((taskItem) => isProgressTask(taskItem))
      const unchangedTask = progressTasks.find((taskItem) => taskItem.id === 'progress-3')

      expect(unchangedTask?.currentValue).toBe(200)
    })
  })

  describe('mixed task types', () => {
    it('should handle daily + progress + one-time in one session', async () => {
      const dailyTask: DailyTask = {
        id: 'mixed-daily',
        title: 'Daily task',
        type: 'daily',
        targetDays: 100,
        completedDates: [],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }

      const progressTask: ProgressTask = {
        id: 'mixed-progress',
        title: 'Progress task',
        type: 'progress',
        completedValues: [],
        targetValue: 1000,
        currentValue: 100,
        unit: 'points',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }

      const oneTimeTask: OneTimeTask = {
        id: 'mixed-onetime',
        title: 'One-time task',
        type: 'one-time',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
        checkInEnabled: true,
      }

      setMockTasks([dailyTask, progressTask, oneTimeTask])

      const router = createTestRouter()
      const pinia = createPinia()
      const i18n = createTestI18n()

      await router.push('/control')
      await router.isReady()

      const screen = await render(ControlView, {
        global: {
          plugins: [router, pinia, i18n],
        },
      })

      await expect.element(screen.getByText('Daily task')).toBeVisible()

      let yesButton = screen.getByTestId('checkin-yes')
      await yesButton.click()

      await expect.element(screen.getByText('Progress task')).toBeVisible()

      yesButton = screen.getByTestId('checkin-yes')
      await yesButton.click()

      await expect.element(screen.getByText(/How much points today\?/iu)).toBeVisible()

      await expect.element(screen.getByPlaceholder(/Enter amount of points/iu)).toBeVisible()

      const input = screen.getByPlaceholder(/Enter amount of points/iu)
      await input.fill('250')

      const confirmButton = screen.getByText(/Record/iu)
      await confirmButton.click()

      await expect.element(screen.getByText('One-time task')).toBeVisible()

      const noButton = screen.getByTestId('checkin-no')
      await noButton.click()

      await expect.element(screen.getByText('All done!')).toBeVisible()

      const tasks = getMockTasksStorage()
      const finalDaily = tasks.find((task) => isDailyTask(task))
      const finalProgress = tasks.find((task) => isProgressTask(task))
      const finalOneTime = tasks.find((task) => isOneTimeTask(task))

      expect(finalDaily?.completedDates).toContain(TEST_DATE)
      expect(finalProgress?.currentValue).toBe(350)
      expect(finalOneTime).toBeDefined()
      expect(finalOneTime?.completedAt).toBeUndefined()
    })
  })
})
