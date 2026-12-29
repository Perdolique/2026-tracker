interface Invocation {
  signal?: AbortSignal
}

export interface TrackerTool {
  name: string
  description: string
  inputSchema: object
  effect: 'none' | 'modifies' | 'consequential'
  execute: (input: unknown, options?: Invocation) => Promise<object>
}

interface RegistrationOptions {
  signal: AbortSignal
}

interface Registry {
  registerTool: (tool: object, options: RegistrationOptions) => Promise<void> | void
  waitForToolsUntil?: (ready: Promise<unknown>) => void
}

interface ToolWindow extends Window {
  toolManager?: Registry
}

interface ToolDocument extends Document {
  modelContext?: Registry
}

const outputSchema = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    data: { type: 'object' },
    error: { type: 'string' },
  },
  required: ['ok'],
  additionalProperties: false,
}

function registration(tool: TrackerTool, useManager: boolean) {
  const { name, description, inputSchema, effect, execute } = tool
  if (useManager) {
    return {
      name,
      execute,
      naturalLanguageProperties: {
        description,
        inputSchema,
        outputSchema,
        annotations: { effectHint: effect, outputTrustHint: 'untrusted' },
      },
    }
  }

  return {
    name,
    description,
    inputSchema,
    outputSchema,
    execute,
    annotations: {
      readOnlyHint: effect === 'none',
      consequentialHint: effect === 'consequential',
      untrustedContentHint: true,
    },
  }
}

function getRegistry() {
  const manager = (globalThis.window as ToolWindow).toolManager
  const useManager = typeof manager?.registerTool === 'function'
  const registry = useManager ? manager : (document as ToolDocument).modelContext
  if (typeof registry?.registerTool !== 'function') {
    return
  }

  return { registry, useManager }
}

export function announceToolLoading(ready: Promise<unknown>) {
  getRegistry()?.registry.waitForToolsUntil?.(ready)
}

export function registerTrackerTools(load: (signal: AbortSignal) => Promise<TrackerTool[]>) {
  const available = getRegistry()
  if (!available) {
    return
  }
  const { registry, useManager } = available
  const controller = new AbortController()
  const { signal } = controller
  async function register(target: Registry) {
    try {
      const tools = await load(signal)
      signal.throwIfAborted()
      const registrations = tools.map(async tool => {
        const definition = registration(tool, useManager)
        return target.registerTool(definition, { signal })
      })
      await Promise.all(registrations)
    } catch (error) {
      if (!signal.aborted) {
        controller.abort()
        // oxlint-disable-next-line no-console
        console.error('WebMCP registration failed', error)
      }
    }
  }

  const ready = register(registry)
  registry.waitForToolsUntil?.(ready)
  return () => {
    controller.abort()
  }
}
