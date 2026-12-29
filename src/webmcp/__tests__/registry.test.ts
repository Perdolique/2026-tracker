import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerTrackerTools, type TrackerTool } from '../registry'

const tool = {
  name: 'list_tasks',
  effect: 'none',
  description: 'List goals.',
  inputSchema: { type: 'object' },
  execute: vi.fn(),
} satisfies TrackerTool

describe('tool registration', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(document, 'modelContext')
  })

  it('announces the flat Chrome schema and removes it when the profile closes', async () => {
    const registerTool = vi.fn()
    const waitForToolsUntil = vi.fn()
    Object.defineProperty(document, 'modelContext', {
      configurable: true,
      value: { registerTool, waitForToolsUntil },
    })
    const load = vi.fn().mockResolvedValue([tool])
    const stop = registerTrackerTools(load)
    await waitForToolsUntil.mock.calls[0][0]

    expect(registerTool).toHaveBeenCalledWith(expect.objectContaining({
      name: 'list_tasks',
      description: 'List goals.',
      inputSchema: { type: 'object' },
      outputSchema: expect.objectContaining({ type: 'object' }),
      execute: tool.execute,
      annotations: { readOnlyHint: true, consequentialHint: false, untrustedContentHint: true },
    }), { signal: expect.any(AbortSignal) })

    const [[, { signal }]] = registerTool.mock.calls

    expect(signal.aborted).toBe(false)

    stop?.()

    expect(signal.aborted).toBe(true)
  })

  it('withdraws the group if registration fails part way through', async () => {
    const error = new Error('Rejected tool')
    const registerTool = vi.fn().mockResolvedValueOnce(null).mockRejectedValueOnce(error)
    const waitForToolsUntil = vi.fn()
    const report = vi.spyOn(console, 'error').mockImplementation(vi.fn<typeof console.error>())
    Object.defineProperty(document, 'modelContext', {
      configurable: true,
      value: { registerTool, waitForToolsUntil },
    })
    const load = vi.fn().mockResolvedValue([tool, { ...tool, name: 'get_task' }])
    registerTrackerTools(load)
    await waitForToolsUntil.mock.calls[0][0]

    expect(registerTool.mock.calls[0][1].signal.aborted).toBe(true)
    expect(report).toHaveBeenCalledWith('WebMCP registration failed', error)
  })

  it('skips loading task code without WebMCP', () => {
    const load = vi.fn()
    registerTrackerTools(load)

    expect(load).not.toHaveBeenCalled()
  })
})
