import * as valibot from 'valibot'
import { toJsonSchema } from '@valibot/to-json-schema'
import { getAllTasks, getTaskById, type TaskRequest } from '@/api/task-api'
import { activityDateSchema, calendarDateSchema } from '@/models/calendar-date'
import { hasProgressChange, progressAmount, progressChanges } from '@/models/progress-update'
import { getCurrentDate, isTaskCompleted, type Task } from '@/models/task'
import type { useTaskStore } from '@/stores/task-store'
import type { TrackerTool } from './registry'

interface ToolContext {
  owner: string
  signal: AbortSignal
  store: ReturnType<typeof useTaskStore>
  confirmDelete: (kind: 'task' | 'day' | 'value', label: string) => boolean
}

interface Action<Schema extends valibot.GenericSchema> {
  name: string
  description: string
  effect: TrackerTool['effect']
  schema: Schema
  run: (input: valibot.InferOutput<Schema>, request: TaskRequest) => Promise<object | null>
}

const taskId = valibot.pipe(valibot.string(), valibot.uuid())
const title = valibot.pipe(valibot.string(), valibot.trim(), valibot.minLength(1))
const target = valibot.pipe(valibot.number(), valibot.integer(), valibot.minValue(1))
const completionId = valibot.pipe(valibot.number(), valibot.integer(), valibot.minValue(1), valibot.maxValue(Number.MAX_SAFE_INTEGER))
const metadata = {
  description: valibot.optional(valibot.pipe(valibot.string(), valibot.maxLength(1000))),
  checkInEnabled: valibot.optional(valibot.boolean()),
  targetDays: valibot.optional(valibot.pipe(target, valibot.maxValue(9999))),
  targetValue: valibot.optional(target),
  unit: valibot.optional(title),
}
const date = valibot.optional(activityDateSchema)
const byId = valibot.strictObject({ taskId })
const invalidTask = 'Check the task ID and type with list_tasks.'
const failedWrite = 'Could not confirm the change. Read the task again before retrying.'
const cancelled = 'Cancelled.'

function summary(task: Task) {
  const completed = isTaskCompleted(task)
  const base = { id: task.id, title: task.title, type: task.type, checkInEnabled: task.checkInEnabled, completed }
  switch (task.type) {
    case 'daily': {
      return { ...base, completedDays: task.completedDates.length, targetDays: task.targetDays }
    }
    case 'progress': {
      return { ...base, currentValue: task.currentValue, targetValue: task.targetValue, unit: task.unit }
    }
    case 'one-time': {
      return { ...base, completedAt: task.completedAt }
    }
  }
}

function saved(task: Task | null) {
  return task ? summary(task) : null
}

function failure(error: string) {
  return { ok: false, error }
}

export function createTaskTools(context: ToolContext): TrackerTool[] {
  const { store, owner, signal, confirmDelete } = context
  const headers = { 'X-Tracker-Owner': owner }

  function tool<Schema extends valibot.GenericSchema>(action: Action<Schema>): TrackerTool {
    const { name, description, effect, schema, run } = action
    const inputSchema = toJsonSchema(schema, { ignoreActions: ['check', 'trim', 'finite'] })
    const writes = effect !== 'none'
    return {
      name,
      description,
      inputSchema,
      effect,
      async execute(input, options) {
        const invocation = options?.signal
        const active = invocation ? AbortSignal.any([signal, invocation]) : signal
        if (active.aborted) {
          return failure(cancelled)
        }
        const parsed = valibot.safeParse(schema, input)
        if (!parsed.success) {
          return failure('Invalid arguments. Check the input schema and calendar dates.')
        }
        if (writes && store.editingTaskId !== null) {
          return failure('Close the task editor before making changes.')
        }
        if (writes && store.agentWriting) {
          return failure('Wait for the current change to finish.')
        }
        if (writes) {
          store.agentWriting = true
        }
        try {
          const data = await run(parsed.output, { headers, signal: active })
          active.throwIfAborted()
          if (!data) {
            const message = writes ? failedWrite : 'Cannot read this task. Check the session and task ID.'
            return failure(message)
          }
          if ('error' in data) {
            return data
          }
          return { ok: true, data }
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError')) {
            // oxlint-disable-next-line no-console
            console.error('WebMCP task failed', error)
          }
          const message = writes ? failedWrite : 'Cannot load tasks. Check the session.'
          return failure(message)
        } finally {
          if (writes) {
            store.agentWriting = false
          }
        }
      },
    }
  }

  return [
    tool({
      name: 'list_tasks',
      description: 'List my 2026 goals, including completed tasks, IDs, targets and totals. Use get_task for history.',
      effect: 'none',
      schema: valibot.strictObject({}),
      async run(_input, request) {
        const tasks = await getAllTasks(request)
        const summaries = tasks.map(task => summary(task))
        return { tasks: summaries }
      },
    }),
    tool({
      name: 'get_task',
      description: 'Read one goal and its full history. Progress entries have an ID, a UTC timestamp, and a value.',
      effect: 'none',
      schema: byId,
      async run(input, request) {
        const task = await getTaskById(input.taskId, request)
        return task ?? null
      },
    }),
    tool({
      name: 'create_task',
      description: 'Create a goal. Daily requires targetDays. Progress requires targetValue and unit. One-time takes no target.',
      effect: 'modifies',
      schema: valibot.strictObject({
        type: valibot.picklist(['daily', 'progress', 'one-time']),
        title, ...metadata,
      }),
      async run(input, request) {
        const daily = input.type === 'daily'
        const progress = input.type === 'progress'
        const validDays = daily === (input.targetDays !== undefined)
        const validTarget = progress === (input.targetValue !== undefined)
        const validUnit = progress === (input.unit !== undefined)
        if (!validDays || !validTarget || !validUnit) {
          return failure('Provide only the target fields required by this goal type.')
        }
        const task = await store.addTask(input, request)
        return saved(task)
      },
    }),
    tool({
      name: 'update_task',
      description: 'Change goal details or check-in settings. Supply only changed fields. Use targetDays for daily goals, targetValue and unit for progress.',
      effect: 'modifies',
      schema: valibot.strictObject({ taskId, title: valibot.optional(title), ...metadata }),
      async run(input, request) {
        const { taskId: id, ...changes } = input
        const task = await getTaskById(id, request)
        request.signal.throwIfAborted()
        if (!task) {
          return failure(invalidTask)
        }
        const keys = Object.keys(changes)
        const wrongDays = task.type !== 'daily' && changes.targetDays !== undefined
        const hasProgressFields = changes.targetValue !== undefined || changes.unit !== undefined
        if (keys.length === 0 || wrongDays || (task.type !== 'progress' && hasProgressFields)) {
          return failure('Supply changes that match the goal type.')
        }
        const updated = await store.updateTask({ ...task, ...changes }, request)
        return saved(updated)
      },
    }),
    tool({
      name: 'delete_task',
      description: 'Permanently delete a goal and all its history after confirmation.',
      effect: 'consequential',
      schema: byId,
      async run(input, request) {
        const task = await getTaskById(input.taskId, request)
        request.signal.throwIfAborted()
        if (!task) {
          return failure(invalidTask)
        }
        if (!confirmDelete('task', task.title)) {
          return failure(cancelled)
        }
        const deleted = await store.removeTask(task.id, request)
        return deleted ? { deleted: task.id } : null
      },
    }),
    tool({
      name: 'set_one_time_completion',
      description: 'Complete a one-time goal today (UTC) or earlier or reopen it with completed false and no date.',
      effect: 'modifies',
      schema: valibot.strictObject({ taskId, completed: valibot.boolean(), date }),
      async run(input, request) {
        const task = await getTaskById(input.taskId, request)
        request.signal.throwIfAborted()
        if (task?.type !== 'one-time' || (!input.completed && input.date !== undefined)) {
          return failure(invalidTask)
        }
        const completedAt = input.completed ? input.date ?? getCurrentDate() : undefined
        const updated = await store.updateTask({ ...task, completedAt }, request)
        return saved(updated)
      },
    }),
    tool({
      name: 'add_daily_completion',
      description: 'Check in for a daily goal. Use today (UTC, default) or an earlier date. Each day counts once.',
      effect: 'modifies',
      schema: valibot.strictObject({ taskId, date }),
      async run(input, request) {
        const day = input.date ?? getCurrentDate()
        const updated = await store.addDailyCompletionToTask(input.taskId, day, request)
        return saved(updated)
      },
    }),
    tool({
      name: 'remove_daily_completion',
      description: 'Remove a daily check-in by calendar date after confirmation.',
      effect: 'consequential',
      schema: valibot.strictObject({ taskId, date: calendarDateSchema }),
      async run(input, request) {
        const task = await getTaskById(input.taskId, request)
        request.signal.throwIfAborted()
        if (task?.type !== 'daily' || !task.completedDates.includes(input.date)) {
          return failure(invalidTask)
        }
        const label = `${task.title} — ${input.date}`
        if (!confirmDelete('day', label)) {
          return failure(cancelled)
        }
        const updated = await store.deleteDailyCompletionFromTask(task.id, input.date, request)
        return saved(updated)
      },
    }),
    tool({
      name: 'add_progress_value',
      description: 'Add one positive amount, not a running total. Pass YYYY-MM-DD for today or earlier (stored at noon UTC) or omit date for now. Repeating adds twice. Check get_task before retrying.',
      effect: 'modifies',
      schema: valibot.strictObject({
        taskId, value: progressAmount, date,
      }),
      async run(input, request) {
        const entry = { value: input.value, date: input.date }
        const updated = await store.addProgressValueToTask(input.taskId, entry, request)
        return saved(updated)
      },
    }),
    tool({
      name: 'update_progress_value',
      description: 'Correct one entry by completionId from get_task. Supply date (YYYY-MM-DD, today or earlier at noon UTC), replacement value or both. Omitted fields stay unchanged.',
      effect: 'modifies',
      schema: valibot.pipe(
        valibot.strictObject({ taskId, completionId, ...progressChanges }),
        valibot.check(input => hasProgressChange(input)),
      ),
      async run(input, request) {
        const updated = await store.updateProgressValue(input, request)
        return saved(updated)
      },
    }),
    tool({
      name: 'remove_progress_value',
      description: 'Remove one progress entry by its completionId from get_task after confirmation.',
      effect: 'consequential',
      schema: valibot.strictObject({
        taskId, completionId,
      }),
      async run(input, request) {
        const task = await getTaskById(input.taskId, request)
        request.signal.throwIfAborted()
        if (task?.type !== 'progress') {
          return failure(invalidTask)
        }
        const entry = task.completedValues.find(item => item.id === input.completionId)
        if (!entry) {
          return failure('Unknown completion ID.')
        }
        const label = `${task.title} — ${entry.date} — ${entry.value} ${task.unit} (#${entry.id})`
        if (!confirmDelete('value', label)) {
          return failure(cancelled)
        }
        const updated = await store.deleteProgressValueFromTask(task.id, entry.id, request)
        return saved(updated)
      },
    }),
  ]
}
