import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref, watchEffect } from 'vue'
import { createPinia, defineStore } from 'pinia'
import { registerUpdates, trackStoreActivity } from '../pwa'

describe('service worker updates', () => {
  it('tracks pending saves without making renders depend on other actions', async () => {
    const saved = Promise.withResolvers<boolean>()
    const useStore = defineStore('activity', () => {
      return {
        read: () => true,
        save: async (request: Promise<boolean>) => request,
      }
    })
    const store = useStore(createPinia())
    const busy = trackStoreActivity(store)
    const render = vi.fn(() => {
      store.read()
    })
    const stop = watchEffect(render)
    const failed = Promise.withResolvers<boolean>()
    const saving = store.save(saved.promise)
    const failing = store.save(failed.promise)
    await nextTick()

    expect(busy.value).toBe(true)
    expect(render).toHaveBeenCalledTimes(1)

    saved.resolve(true)
    await saving

    expect(busy.value).toBe(true)

    failed.reject(new Error('Save failed'))

    await expect(failing).rejects.toThrow('Save failed')

    await nextTick()
    stop()

    expect(busy.value).toBe(false)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('keeps the first page and reloads once after pending edits finish', async () => {
    const update = vi.fn()
    const unavailable = new Error('Offline')
    const report = vi.spyOn(console, 'error').mockImplementation(vi.fn<typeof console.error>())
    const register = vi.fn().mockRejectedValueOnce(unavailable).mockResolvedValue({ update })
    const workers = Object.assign(new EventTarget(), { register, controller: null as object | null })
    const reload = vi.fn()
    const canReload = ref(true)
    vi.useFakeTimers()
    vi.stubGlobal('navigator', { serviceWorker: workers, onLine: true })
    vi.stubGlobal('location', { reload })

    try {
      await registerUpdates(() => canReload.value)

      expect(report).toHaveBeenCalledWith('Service worker update failed', unavailable)

      globalThis.dispatchEvent(new Event('online'))
      await nextTick()

      expect(register).toHaveBeenCalledTimes(2)
      expect(register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' })

      workers.controller = {}
      workers.dispatchEvent(new Event('controllerchange'))
      await nextTick()

      expect(reload).not.toHaveBeenCalled()

      vi.advanceTimersByTime(300_000)

      expect(update).toHaveBeenCalledTimes(1)

      canReload.value = false
      workers.controller = {}
      workers.dispatchEvent(new Event('controllerchange'))
      await nextTick()

      expect(reload).not.toHaveBeenCalled()

      canReload.value = true
      await nextTick()

      expect(reload).toHaveBeenCalledTimes(1)

      canReload.value = false
      await nextTick()
      canReload.value = true
      await nextTick()
      workers.controller = {}
      workers.dispatchEvent(new Event('controllerchange'))
      await nextTick()

      expect(reload).toHaveBeenCalledTimes(1)
    } finally {
      report.mockRestore()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })
})
