import * as valibot from 'valibot'

function isCalendarDate(value: string): boolean {
  const date = new Date(value)
  const timestamp = date.getTime()
  return Number.isFinite(timestamp) && date.toISOString().startsWith(value)
}

export const calendarDateSchema = valibot.pipe(
  valibot.string(),
  valibot.isoDate(),
  valibot.check(isCalendarDate, 'Use a valid calendar date (YYYY-MM-DD).'),
)

export const activityDateSchema = valibot.pipe(
  calendarDateSchema,
  valibot.check(day => {
    const now = new Date()
    const today = now.toISOString().slice(0, 10)
    return day <= today
  }, 'Use today or an earlier date (UTC).'),
)
