import '@fontsource-variable/inter'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { useTaskStore } from './stores/task-store'
import { useAuthStore } from './stores/auth-store'
import { registerUpdates, trackStoreActivity } from './pwa'
import App from './App.vue'
import router from './router'
import { messages, detectInitialLocale, DEFAULT_LOCALE } from './locales'

const i18n = createI18n({
  legacy: false,
  locale: detectInitialLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages,
})

const app = createApp(App)

app.use(createPinia())
app.use(i18n)
app.use(router)

app.mount('#app')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const tasks = useTaskStore()
  const busy = trackStoreActivity(tasks, useAuthStore())

  await registerUpdates(() => {
    const route = router.currentRoute.value.name
    return route !== 'add-task' && route !== 'control' && !busy.value
      && tasks.editingTaskId === null && !tasks.agentWriting
  })
}
