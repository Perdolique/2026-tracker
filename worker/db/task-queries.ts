import { eq, and, inArray, sql } from 'drizzle-orm'
import { tasks, dailyCompletions, progressCompletions, type TaskRow, type TaskType } from './schema'
import type { Task, DailyTask, ProgressTask, OneTimeTask, CreateTaskData } from '../../src/models/task'
import type { Database } from './queries'

// =============================================================================
// Task Queries (with user scoping)
// =============================================================================

/**
 * Transform DB row + completedDates/completedValues into discriminated union Task
 */
function rowToTask(
  row: TaskRow,
  completedDates: string[] = [],
  completedValues: { id: number; date: string; value: number }[] = []
): Task {
  const base = {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    checkInEnabled: row.checkInEnabled,
  }

  switch (row.type) {
    case 'daily': {
      return {
        ...base,
        type: 'daily',
        targetDays: row.targetDays ?? 30,
        completedDates,
      } satisfies DailyTask
    }

    case 'progress': {
      return {
        ...base,
        type: 'progress',
        targetValue: row.targetValue ?? 100,
        currentValue: row.currentValue ?? 0,
        unit: row.unit ?? 'units',
        completedValues,
      } satisfies ProgressTask
    }

    case 'one-time': {
      return {
        ...base,
        type: 'one-time',
        completedAt: row.completedAt ?? undefined,
      } satisfies OneTimeTask
    }
  }
}

/**
 * Get all tasks for a user with their completed dates
 */
export async function getAllTasks(db: Database, userId: string): Promise<Task[]> {
  const rows = await db.select().from(tasks).where(eq(tasks.userId, userId))

  // Get all daily completions in one query, filtered by taskIds
  const taskIds = rows.map((row) => row.id)
  const dailyData =
    taskIds.length > 0
      ? await db.select().from(dailyCompletions).where(sql`${dailyCompletions.taskId} IN ${taskIds}`)
      : []
  const progressData =
    taskIds.length > 0
      ? await db.select().from(progressCompletions).where(sql`${progressCompletions.taskId} IN ${taskIds}`)
      : []

  // Group completions by taskId
  const dailyByTask = new Map<string, string[]>()
  for (const completion of dailyData) {
    const dates = dailyByTask.get(completion.taskId) ?? []
    dates.push(completion.completedDate)
    dailyByTask.set(completion.taskId, dates)
  }

  const progressByTask = new Map<string, { id: number; date: string; value: number }[]>()
  for (const completion of progressData) {
    const values = progressByTask.get(completion.taskId) ?? []
    values.push({ id: completion.id, date: completion.completedDate, value: completion.value })
    progressByTask.set(completion.taskId, values)
  }

  return rows.map((row) => rowToTask(row, dailyByTask.get(row.id) ?? [], progressByTask.get(row.id) ?? []))
}

/**
 * Get single task by ID (with optional user check)
 */
export async function getTaskById(db: Database, id: string, userId?: string): Promise<Task | null> {
  const conditions = userId === undefined
    ? eq(tasks.id, id)
    : and(eq(tasks.id, id), eq(tasks.userId, userId))

  const rows = await db.select().from(tasks).where(conditions)

  if (rows.length === 0) {
    return null
  }

  const [row] = rows

  let completedDates: string[] = []
  let completedValues: { id: number; date: string; value: number }[] = []

  if (row.type === 'daily') {
    const completions = await db
      .select()
      .from(dailyCompletions)
      .where(eq(dailyCompletions.taskId, id))
    completedDates = completions.map((completion) => completion.completedDate)
  }

  if (row.type === 'progress') {
    const completions = await db
      .select()
      .from(progressCompletions)
      .where(eq(progressCompletions.taskId, id))
    completedValues = completions.map((completion) => {
      return { id: completion.id, date: completion.completedDate, value: completion.value }
    })
  }

  return rowToTask(row, completedDates, completedValues)
}

/**
 * Create a new task for a user
 */
export async function createTask(db: Database, userId: string, data: CreateTaskData): Promise<Task> {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  const baseRow = {
    id,
    userId,
    title: data.title,
    description: data.description ?? null,
    type: data.type as TaskType,
    createdAt: now,
    updatedAt: now,
    checkInEnabled: data.checkInEnabled ?? false,
  }

  switch (data.type) {
    case 'daily': {
      await db.insert(tasks).values({
        ...baseRow,
        targetDays: data.targetDays ?? 30,
      })
      return rowToTask(
        {
          ...baseRow,
          targetDays: data.targetDays ?? 30,
          targetValue: null,
          currentValue: null,
          unit: null,
          completedAt: null,
        },
        []
      )
    }

    case 'progress': {
      await db.insert(tasks).values({
        ...baseRow,
        targetValue: data.targetValue ?? 100,
        currentValue: 0,
        unit: data.unit ?? 'units',
      })
      return rowToTask(
        {
          ...baseRow,
          targetDays: null,
          targetValue: data.targetValue ?? 100,
          currentValue: 0,
          unit: data.unit ?? 'units',
          completedAt: null,
        },
        [],
        [] // Empty completedValues with correct type
      )
    }

    case 'one-time': {
      await db.insert(tasks).values(baseRow)
      return rowToTask(
        {
          ...baseRow,
          targetDays: null,
          targetValue: null,
          currentValue: null,
          unit: null,
          completedAt: null,
        },
        []
      )
    }
  }
}

/**
 * Update a task (with user ownership check)
 * Returns the updated task, or null if task doesn't exist or doesn't belong to user
 */
export async function updateTask(db: Database, userId: string, task: Task): Promise<Task | null> {
  const baseUpdate = {
    title: task.title,
    description: task.description ?? null,
    checkInEnabled: task.checkInEnabled,
    updatedAt: new Date().toISOString(),
  }

  const ownershipCondition = and(eq(tasks.id, task.id), eq(tasks.userId, userId))

  let result: D1Result | null = null
  switch (task.type) {
    case 'daily': {
      result = await db
        .update(tasks)
        .set({
          ...baseUpdate,
          targetDays: task.targetDays,
        })
        .where(ownershipCondition)

      if (result.meta.changes === 0) {
        return null
      }

      break
    }

    case 'progress': {
      // Don't sync completedValues - they are managed by separate delete endpoint
      // Only update task metadata
      result = await db
        .update(tasks)
        .set({
          ...baseUpdate,
          targetValue: task.targetValue,
          unit: task.unit,
          // CurrentValue is managed by check-in and deletion, don't override
        })
        .where(ownershipCondition)

      if (result.meta.changes === 0) {
        return null
      }
      break
    }

    case 'one-time': {
      result = await db
        .update(tasks)
        .set({
          ...baseUpdate,
          completedAt: task.completedAt ?? null,
        })
        .where(ownershipCondition)

      if (result.meta.changes === 0) {
        return null
      }
      break
    }
  }

  // Fetch and return the updated task with fresh server timestamp
  return getTaskById(db, task.id, userId)
}

/**
 * Delete a task (with user ownership check)
 * Returns true if task was deleted, false if not found or doesn't belong to user
 */
export async function deleteTask(db: Database, id: string, userId: string): Promise<boolean> {
  // Cascade delete will handle daily_completions
  const result = await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
  return result.meta.changes > 0
}

/**
 * Add a single daily completion date (idempotent on duplicate date)
 * Returns updated task or null if task not found or not a daily task
 */
export async function addDailyCompletion({
  db,
  userId,
  taskId,
  date,
}: {
  db: Database
  userId: string
  taskId: string
  date: string
}): Promise<Task | null> {
  const task = await getTaskById(db, taskId, userId)
  if (task?.type !== 'daily') {
    return null
  }

  const insertResult = await db
    .insert(dailyCompletions)
    .values({
      taskId,
      completedDate: date,
    })
    .onConflictDoNothing({
      target: [dailyCompletions.taskId, dailyCompletions.completedDate],
    })

  const didInsertRow = insertResult.meta.changes > 0
  if (didInsertRow) {
    const now = new Date().toISOString()
    await db
      .update(tasks)
      .set({ updatedAt: now })
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
  }

  return getTaskById(db, taskId, userId)
}

/**
 * Delete a single daily completion date
 * Returns updated task or null if task/date not found or task is not daily
 */
export async function deleteDailyCompletion({
  db,
  userId,
  taskId,
  date,
}: {
  db: Database
  userId: string
  taskId: string
  date: string
}): Promise<Task | null> {
  const task = await getTaskById(db, taskId, userId)
  if (task?.type !== 'daily') {
    return null
  }

  const deleteResult = await db
    .delete(dailyCompletions)
    .where(and(eq(dailyCompletions.taskId, taskId), eq(dailyCompletions.completedDate, date)))

  const didDeleteRow = deleteResult.meta.changes > 0
  if (!didDeleteRow) {
    return null
  }

  const now = new Date().toISOString()
  await db
    .update(tasks)
    .set({ updatedAt: now })
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))

  return getTaskById(db, taskId, userId)
}

function refreshProgress(db: Database, { taskId, userId, recalculate = true }: {
  taskId: string
  userId: string
  recalculate?: boolean
}) {
  const total = sql<number>`(SELECT COALESCE(SUM(${progressCompletions.value}), 0)
    FROM ${progressCompletions} WHERE ${progressCompletions.taskId} = ${taskId})`
  const updatedAt = new Date().toISOString()
  return db.update(tasks)
    .set(recalculate ? { currentValue: total, updatedAt } : { updatedAt })
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId), sql`changes() > 0`))
}

export async function updateProgressValue({
  db, taskId, userId, completionId, date, value,
}: {
  db: Database
  taskId: string
  userId: string
  completionId: number
  date?: string
  value?: number
}): Promise<Task | null> {
  const ownedTask = db.select({ id: tasks.id }).from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId), eq(tasks.type, 'progress')))
  const completedDate = date === undefined ? undefined : `${date}T12:00:00.000Z`
  const update = db.update(progressCompletions)
    .set({ completedDate, value })
    .where(and(eq(progressCompletions.id, completionId), inArray(progressCompletions.taskId, ownedTask)))
  const refresh = refreshProgress(db, { taskId, userId, recalculate: value !== undefined })
  const [result] = await db.batch([update, refresh])
  return result.meta.changes > 0 ? getTaskById(db, taskId, userId) : null
}

/**
 * Add a new progress value to a progress task
 * Returns updated task or null if task not found or not a progress task
 */
export async function addProgressValue({
  db,
  userId,
  taskId,
  value,
  date,
}: {
  db: Database
  userId: string
  taskId: string
  date?: string
  value: number
}): Promise<Task | null> {
  // Verify ownership and task type
  const task = await getTaskById(db, taskId, userId)
  if (task?.type !== 'progress') {
    return null
  }

  const now = new Date().toISOString()

  const completedDate = date === undefined ? now : `${date}T12:00:00.000Z`
  const insert = db.insert(progressCompletions).values({
    taskId,
    completedDate,
    value,
  })

  const refresh = refreshProgress(db, { taskId, userId })
  await db.batch([insert, refresh])

  return getTaskById(db, taskId, userId)
}

/**
 * Record a check-in for a task (with user ownership check)
 * Returns the updated task, or null if not found or doesn't belong to user
 */
export interface CheckInParams {
  db: Database
  taskId: string
  userId: string
  completed: boolean
  value?: number
}

export async function recordCheckIn(params: CheckInParams): Promise<Task | null> {
  const { db, taskId, userId, completed, value } = params
  const task = await getTaskById(db, taskId, userId)

  if (!task) {
    return null
  }

  if (!completed) {
    return task
  }

  const now = new Date().toISOString()
  const today = now.split('T')[0] ?? ''
  const ownershipCondition = and(eq(tasks.id, taskId), eq(tasks.userId, userId))

  switch (task.type) {
    case 'daily': {
      return addDailyCompletion({
        db,
        userId,
        taskId,
        date: today,
      })
    }

    case 'progress': {
      // Add value to current progress
      if (value !== undefined && value > 0) {
        // Reuse addProgressValue to avoid duplication and fix placeholder ID bug
        return addProgressValue({ db, userId, taskId, value })
      }
      break
    }

    case 'one-time': {
      // Mark as completed
      await db
        .update(tasks)
        .set({ completedAt: today, updatedAt: now })
        .where(ownershipCondition)
      task.completedAt = today
      task.updatedAt = now
      break
    }
  }

  return task
}

/**
 * Delete a single progress completion and recalculate currentValue
 * Returns updated task or null if completion/task not found
 */
export async function deleteProgressCompletion({
  db,
  userId,
  taskId,
  completionId,
}: {
  db: Database
  userId: string
  taskId: string
  completionId: number
}): Promise<Task | null> {
  // Verify ownership
  const task = await getTaskById(db, taskId, userId)
  if (task?.type !== 'progress') {
    return null
  }

  // Delete the completion
  const remove = db
    .delete(progressCompletions)
    .where(and(eq(progressCompletions.id, completionId), eq(progressCompletions.taskId, taskId)))

  const refresh = refreshProgress(db, { taskId, userId })
  const [result] = await db.batch([remove, refresh])
  if (result.meta.changes === 0) {
    return null
  }

  return getTaskById(db, taskId, userId)
}
