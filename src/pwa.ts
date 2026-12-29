import { ref, watch } from 'vue'
import type { StoreGeneric } from 'pinia'

const updateInterval = 5 * 60 * 1000

export function trackStoreActivity(...stores: StoreGeneric[]) {
  // Actions called from templates must not subscribe the render to the counter.
  let actions = 0
  const busy = ref(false)
  function finish() {
    actions -= 1
    busy.value = actions > 0
  }

  type Listener = Parameters<StoreGeneric['$onAction']>[0]
  function start({ after, onError }: Parameters<Listener>[0]) {
    actions += 1
    busy.value = true
    after(finish)
    onError(finish)
  }

  for (const store of stores) {
    store.$onAction(start)
  }
  return busy
}

export async function registerUpdates(canReload: () => boolean) {
  const workers = navigator.serviceWorker
  const pending = ref(false)
  let { controller } = workers

  workers.addEventListener('controllerchange', () => {
    const next = workers.controller
    if (controller && next && controller !== next) {
      pending.value = true
    }
    controller = next
  })

  watch(() => pending.value && canReload(), () => {
    globalThis.location.reload()
  }, { once: true, flush: 'post' })

  let registration: ServiceWorkerRegistration | null = null
  let checking = false

  async function checkForUpdate() {
    if (checking || registration?.installing) {return}
    checking = true
    try {
      if (registration) {
        await registration.update()
      } else {
        registration = await workers.register('/sw.js', { updateViaCache: 'none' })
      }
    } catch (error) {
      // oxlint-disable-next-line no-console
      console.error('Service worker update failed', error)
    } finally {
      checking = false
    }
  }

  function checkWhenVisible() {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void checkForUpdate()
    }
  }

  document.addEventListener('visibilitychange', checkWhenVisible)
  globalThis.addEventListener('online', checkWhenVisible)
  globalThis.setInterval(checkWhenVisible, updateInterval)
  await checkForUpdate()
}
