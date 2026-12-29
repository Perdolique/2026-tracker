import * as valibot from 'valibot'
import { activityDateSchema } from './calendar-date'

export const progressAmount = valibot.pipe(valibot.number(), valibot.finite(), valibot.minValue(0.01))

export const progressChanges = {
  date: valibot.optional(activityDateSchema),
  value: valibot.optional(progressAmount),
}

export function hasProgressChange(input: { date?: string; value?: number }) {
  return input.date !== undefined || input.value !== undefined
}
