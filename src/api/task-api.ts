import { HTTPError } from 'ky'
import { api } from './client'
import type { Task, CreateTaskData } from '@/models/task'

interface UpdateTaskPayload {
  id: string
  title: string
  description?: string
  type: Task['type']
  checkInEnabled: boolean
  targetDays?: number
  targetValue?: number
  unit?: string
  completedAt?: string
}

// Get current ISO date string (YYYY-MM-DD)
export function getCurrentDate(): string {
  const [date] = new Date().toISOString().split('T')
  return date
}

export interface ProgressEntry {
  value: number
  date?: string
}

export interface TaskRequest {
  headers: Record<string, string>
  signal: AbortSignal
}

// Get all tasks
export async function getAllTasks(options?: TaskRequest): Promise<Task[]> {
  return api.get('tasks', options).json<Task[]>()
}

// Get single task by ID
export async function getTaskById(id: string, options?: TaskRequest): Promise<Task | undefined> {
  try {
    return await api.get(`tasks/${id}`, options).json<Task>()
  } catch (error) {
    if (error instanceof HTTPError && error.response.status === 404) {
      return
    }
    throw error
  }
}

// Create new task
export async function createTask(data: CreateTaskData, options?: TaskRequest): Promise<Task> {
  return api.post('tasks', { ...options, json: data }).json<Task>()
}

function toUpdateTaskPayload(task: Task): UpdateTaskPayload {
  const basePayload = {
    id: task.id,
    title: task.title,
    description: task.description,
    type: task.type,
    checkInEnabled: task.checkInEnabled,
  }

  switch (task.type) {
    case 'daily': {
      return {
        ...basePayload,
        targetDays: task.targetDays,
      }
    }

    case 'progress': {
      return {
        ...basePayload,
        targetValue: task.targetValue,
        unit: task.unit,
      }
    }

    case 'one-time': {
      return {
        ...basePayload,
        completedAt: task.completedAt,
      }
    }
  }
}

// Update existing task
export async function updateTask(task: Task, options?: TaskRequest): Promise<Task> {
  const taskData = toUpdateTaskPayload(task)
  return api.put(`tasks/${task.id}`, { ...options, json: taskData }).json<Task>()
}

// Delete task
export async function deleteTask(id: string, options?: TaskRequest): Promise<void> {
  await api.delete(`tasks/${id}`, options)
}

// Record daily check-in for a task
export async function recordCheckIn(
  taskId: string,
  completed: boolean,
  value?: number
): Promise<Task> {
  return api.post(`tasks/${taskId}/checkin`, { json: { completed, value } }).json<Task>()
}

// Add single daily completion date
export async function addDailyCompletion(taskId: string, date: string, options?: TaskRequest): Promise<Task> {
  return api.post(`tasks/${taskId}/daily-completions`, { ...options, json: { date } }).json<Task>()
}

// Delete single daily completion date
export async function deleteDailyCompletion(taskId: string, date: string, options?: TaskRequest): Promise<Task> {
  const encodedDate = encodeURIComponent(date)
  return api.delete(`tasks/${taskId}/daily-completions/${encodedDate}`, options).json<Task>()
}

// Add new progress value
export async function addProgressValue(taskId: string, entry: ProgressEntry, options?: TaskRequest): Promise<Task> {
  return api.post(`tasks/${taskId}/completions`, { ...options, json: entry }).json<Task>()
}

export interface ProgressUpdate extends Partial<ProgressEntry> {
  taskId: string
  completionId: number
}

export async function updateProgressValue(
  { taskId, completionId, ...changes }: ProgressUpdate,
  options?: TaskRequest,
): Promise<Task> {
  return api.patch(`tasks/${taskId}/completions/${completionId}`, { ...options, json: changes }).json<Task>()
}

// Delete single progress completion
export async function deleteProgressCompletion(taskId: string, completionId: number, options?: TaskRequest): Promise<Task> {
  return api.delete(`tasks/${taskId}/completions/${completionId}`, options).json<Task>()
}
