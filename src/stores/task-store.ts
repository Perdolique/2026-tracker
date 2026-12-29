import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { isTaskCompleted, isDailyTask, isDailyTaskCompletedToday, type Task, type CreateTaskData } from '@/models/task'
import * as taskApi from '@/api/task-api'

export const useTaskStore = defineStore('tasks', () => {
  const editingTaskId = ref<string | null>(null)
  const agentWriting = ref(false)
  const tasks = ref<Task[]>([])
  const isLoading = ref(false)
  const errorMessage = ref<string | null>(null)
  const hasFetched = ref(false)
  const activeTasks = computed(() => tasks.value.filter((task) => !isTaskCompleted(task)))
  const completedTasks = computed(() => tasks.value.filter((task) => isTaskCompleted(task)))

  // Sorted tasks with priority: check-in enabled → recently updated
  const sortedActiveTasks = computed(() =>
    activeTasks.value.toSorted((taskA, taskB) => {
      // Priority 1: Tasks that require check-in
      if (taskA.checkInEnabled && !taskB.checkInEnabled) {
        return -1
      }
      if (!taskA.checkInEnabled && taskB.checkInEnabled) {
        return 1
      }

      // Priority 2: Recently updated (desc)
      const aUpdated = new Date(taskA.updatedAt).getTime()
      const bUpdated = new Date(taskB.updatedAt).getTime()
      return bUpdated - aUpdated
    })
  )

  const sortedCompletedTasks = computed(() =>
    // Completed tasks: sort by update date (most recent first)
    completedTasks.value.toSorted((taskA, taskB) => {
      const aUpdated = new Date(taskA.updatedAt).getTime()
      const bUpdated = new Date(taskB.updatedAt).getTime()
      return bUpdated - aUpdated
    })
  )

  function getTasksForCheckIn(): Task[] {
    const filtered = activeTasks.value.filter((task) => {
      // Only include tasks with check-in enabled
      if (!task.checkInEnabled) {
        return false
      }
      // Skip daily tasks that were already completed today
      if (isDailyTask(task)) {
        const completedToday = isDailyTaskCompletedToday(task)
        if (completedToday) {
          return false
        }
      }
      return true
    })
    return filtered
  }

  function loadProfileTasks(profileTasks: Task[]) {
    tasks.value = profileTasks
    hasFetched.value = true
    errorMessage.value = null
  }

  function applyTask(task: Task) {
    const index = tasks.value.findIndex(item => item.id === task.id)
    if (index === -1) {
      tasks.value.push(task)
    } else {
      tasks.value[index] = task
    }
  }

  async function fetchTasks(): Promise<void> {
    // Only show loading indicator on first fetch (stale-while-revalidate)
    const isInitialLoad = !hasFetched.value
    if (isInitialLoad) {
      isLoading.value = true
    }

    try {
      tasks.value = await taskApi.getAllTasks()
      hasFetched.value = true
      // Clear error on successful refresh
      errorMessage.value = null
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : 'Failed to fetch tasks'
    } finally {
      if (isInitialLoad) {
        isLoading.value = false
      }
    }
  }

  function clearError(): void {
    errorMessage.value = null
  }

  async function saveTask(
    send: () => Promise<Task>,
    options: taskApi.TaskRequest | undefined,
    fallback: string,
  ): Promise<Task | null> {
    if (!options) {
      errorMessage.value = null
    }
    try {
      const task = await send()
      options?.signal.throwIfAborted()
      applyTask(task)
      return task
    } catch (error) {
      if (options) {
        throw error
      }
      errorMessage.value = error instanceof Error ? error.message : fallback
      return null
    }
  }

  async function addTask(data: CreateTaskData, options?: taskApi.TaskRequest): Promise<Task | null> {
    return saveTask(async () => taskApi.createTask(data, options), options, 'Failed to create task')
  }

  async function removeTask(taskId: string, options?: taskApi.TaskRequest): Promise<boolean> {
    if (!options) {
      errorMessage.value = null
    }

    try {
      await taskApi.deleteTask(taskId, options)
      options?.signal.throwIfAborted()
      tasks.value = tasks.value.filter((task) => task.id !== taskId)
      return true
    } catch (error) {
      if (options) {
        throw error
      }
      errorMessage.value = error instanceof Error ? error.message : 'Failed to delete task'
      return false
    }
  }

  async function updateTask(task: Task, options?: taskApi.TaskRequest): Promise<Task | null> {
    return saveTask(async () => taskApi.updateTask(task, options), options, 'Failed to update task')
  }

  async function processCheckIn(
    taskId: string,
    completed: boolean,
    value?: number
  ): Promise<void> {
    errorMessage.value = null
    try {
      const updatedTask = await taskApi.recordCheckIn(taskId, completed, value)

      applyTask(updatedTask)
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : 'Failed to process check-in'
    }
  }

  async function addDailyCompletionToTask(taskId: string, date: string, options?: taskApi.TaskRequest): Promise<Task | null> {
    return saveTask(async () => taskApi.addDailyCompletion(taskId, date, options), options, 'Failed to add daily completion')
  }

  async function deleteDailyCompletionFromTask(taskId: string, date: string, options?: taskApi.TaskRequest): Promise<Task | null> {
    return saveTask(async () => taskApi.deleteDailyCompletion(taskId, date, options), options, 'Failed to delete daily completion')
  }

  async function addProgressValueToTask(taskId: string, entry: taskApi.ProgressEntry, options?: taskApi.TaskRequest): Promise<Task | null> {
    return saveTask(async () => taskApi.addProgressValue(taskId, entry, options), options, 'Failed to add progress value')
  }

  async function updateProgressValue(
    update: taskApi.ProgressUpdate,
    options?: taskApi.TaskRequest,
  ): Promise<Task | null> {
    return saveTask(async () => taskApi.updateProgressValue(update, options), options, 'Failed to update progress value')
  }

  async function deleteProgressValueFromTask(taskId: string, completionId: number, options?: taskApi.TaskRequest): Promise<Task | null> {
    return saveTask(async () => taskApi.deleteProgressCompletion(taskId, completionId, options), options, 'Failed to delete progress value')
  }

  function getTaskById(taskId: string): Task | undefined {
    return tasks.value.find((task) => task.id === taskId)
  }

  return {
    tasks,
    agentWriting,
    editingTaskId,
    loadProfileTasks,
    isLoading,
    hasFetched,
    error: errorMessage,
    activeTasks,
    completedTasks,
    sortedActiveTasks,
    sortedCompletedTasks,
    getTasksForCheckIn,
    fetchTasks,
    addTask,
    removeTask,
    updateTask,
    processCheckIn,
    addDailyCompletionToTask,
    deleteDailyCompletionFromTask,
    addProgressValueToTask,
    updateProgressValue,
    deleteProgressValueFromTask,
    getTaskById,
    clearError,
  }
})
