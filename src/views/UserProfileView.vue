<template>
  <div :class="$style.container">
    <!-- Loading (only when no data to display yet) -->
    <div v-if="shouldShowLoading" :class="$style.loading">
      {{ $t('common.loading') }}
    </div>

    <!-- Error: Private profile (show login for non-owners) -->
    <div v-else-if="error === 'private'" :class="$style.error">
      <Icon icon="tabler:lock" :class="$style.errorIcon" />
      <p :class="$style.errorText">{{ $t('profile.privateProfile') }}</p>
      <button :class="$style.loginBtn" @click="authStore.login">
        <svg :class="$style.twitchIcon" viewBox="0 0 24 24" fill="currentColor">
          <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
        </svg>
        {{ $t('common.loginTwitch') }}
      </button>
    </div>

    <!-- Error: Other errors -->
    <div v-else-if="error" :class="$style.error">
      <Icon icon="tabler:mood-sad" :class="$style.errorIcon" />
      <p :class="$style.errorText">{{ errorText }}</p>
      <router-link to="/" :class="$style.homeLink">{{ $t('common.toHome') }}</router-link>
    </div>

    <!-- Profile -->
    <template v-else-if="profile">
      <header :class="$style.header">
        <!-- User bar (only for own profile) -->
        <div v-if="isOwnProfile" :class="$style.userBar">
          <div :class="$style.userInfo">
            <img
              v-if="profile.user.avatarUrl"
              :src="profile.user.avatarUrl"
              :alt="profile.user.displayName"
              :class="$style.avatarSmall"
            />
            <span :class="$style.userName">{{ profile.user.displayName }}</span>
          </div>
          <div :class="$style.userActions">
            <button :class="$style.shareBtn" @click="toggleShare">
              <Icon icon="tabler:settings" :class="$style.settingsIcon" />
            </button>
            <button :class="$style.logoutBtn" @click="handleLogout">
              {{ $t('profile.logout') }}
            </button>
          </div>
        </div>

        <!-- Public profile header (for visitors) -->
        <template v-else>
          <img
            v-if="profile.user.avatarUrl"
            :src="profile.user.avatarUrl"
            :alt="profile.user.displayName"
            :class="$style.avatar"
          />
          <h1 :class="$style.title">{{ profile.user.displayName }}</h1>
        </template>

        <p :class="$style.subtitle">{{ $t('profile.progressTitle') }}</p>

        <!-- Floating controls for visitors (not own profile) -->
        <div v-if="!isOwnProfile" :class="$style.visitorControls">
          <div :class="$style.visitorLanguageSelector">
            <button
              :class="[$style.visitorLangBtn, locale === 'en' && $style.visitorLangActive]"
              @click="setLocale('en')"
              :title="'English'"
            >
              EN
            </button>
            <button
              :class="[$style.visitorLangBtn, locale === 'ru' && $style.visitorLangActive]"
              @click="setLocale('ru')"
              :title="'Русский'"
            >
              RU
            </button>
          </div>

          <router-link v-if="authStore.isLoggedIn" to="/" :class="$style.myGoalsLink" :title="$t('profile.myGoals')">
            →
          </router-link>
          <button v-else :class="$style.compactLoginBtn" @click="authStore.login" :title="$t('common.loginTwitch')">
            <svg :class="$style.twitchIconSmall" viewBox="0 0 24 24" fill="currentColor">
              <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
            </svg>
          </button>
        </div>
      </header>

      <!-- Settings modal (only for own profile) -->
      <div v-if="showShareModal && isOwnProfile" :class="$style.settingsModal" @click.self="showShareModal = false">
        <div :class="$style.settingsContent">
          <button :class="$style.modalCloseBtn" @click="showShareModal = false" :title="$t('common.close')">
            <Icon icon="tabler:x" :class="$style.closeIcon" />
          </button>
          <h3 :class="$style.settingsTitle">{{ $t('profile.settings') }}</h3>

          <!-- Sharing section -->
          <div :class="$style.settingsSection">
            <h4 :class="$style.sectionTitle">{{ $t('profile.sharing') }}</h4>
            <div :class="$style.shareToggle">
            <label :class="$style.toggleLabel">
              <input
                type="checkbox"
                :checked="authStore.user?.isPublic"
                @change="handlePublicToggle"
              />
              <span :class="$style.toggleText">
                {{ authStore.user?.isPublic ? $t('profile.publicProfile') : $t('profile.privateProfileToggle') }}
              </span>
            </label>
          </div>

          <div v-if="authStore.user?.isPublic" :class="$style.shareLink">
            <input
              type="text"
              :value="authStore.shareUrl"
              readonly
              :class="$style.shareLinkInput"
              @click="($event.target as HTMLInputElement).select()"
            />
            <button :class="$style.copyBtn" @click="copyShareLink">
              <Icon :icon="copied ? 'tabler:check' : 'tabler:clipboard'" :class="$style.copyIcon" />
            </button>
          </div>
          </div>

          <!-- Language section -->
          <div :class="$style.settingsSection">
            <h4 :class="$style.sectionTitle">{{ $t('profile.language') }}</h4>
            <div :class="$style.languageButtons">
              <button
                :class="[$style.langBtn, locale === 'en' && $style.langActive]"
                @click="setLocale('en')"
              >
                EN
              </button>
              <button
                :class="[$style.langBtn, locale === 'ru' && $style.langActive]"
                @click="setLocale('ru')"
              >
                RU
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Global Progress -->
      <GlobalProgress
        v-if="allTasks.length > 0"
        :tasks="allTasks"
      />

      <!-- Action buttons (only for own profile) -->
      <div v-if="isOwnProfile" :class="$style.actions">
        <button
          :class="$style.addTaskBtn"
          @click="goToAddTask"
        >
          <Icon icon="tabler:plus" :class="$style.addTaskIcon" /> {{ $t('profile.addTask') }}
        </button>
      </div>

      <!-- Empty state -->
      <div v-if="activeTasks.length === 0 && completedTasks.length === 0" :class="$style.empty">
        <p :class="$style.emptyText">{{ $t('profile.noTasksYet') }}</p>
        <p v-if="isOwnProfile" :class="$style.emptyHint">{{ $t('profile.addFirstGoal') }}</p>
      </div>

      <!-- Task list -->
      <div v-else :class="$style.taskList">
        <!-- Own profile: interactive TaskCard -->
        <template v-if="isOwnProfile">
          <TaskCard
            v-for="task in activeTasks"
            :key="task.id"
            :task="task"
            @delete="handleDelete"
          />
        </template>

        <!-- Public profile: read-only cards -->
        <template v-else>
          <TaskCard
            v-for="task in activeTasks"
            :key="task.id"
            :task="task"
            readonly
          />
        </template>
      </div>

      <!-- Completed tasks section -->
      <template v-if="completedTasks.length > 0">
        <!-- Section for own profile -->
        <template v-if="isOwnProfile">
          <h2 :class="$style.sectionTitle">{{ $t('profile.achieved') }}</h2>
          <div :class="$style.taskList">
            <TaskCard
              v-for="task in completedTasks"
              :key="task.id"
              :task="task"
              :completed="true"
              @delete="handleDelete"
            />
          </div>
        </template>

        <!-- Section for public profile -->
        <template v-else>
          <h2 :class="$style.sectionTitle">{{ $t('profile.achieved') }}</h2>
          <div :class="$style.taskList">
            <TaskCard
              v-for="task in completedTasks"
              :key="task.id"
              :task="task"
              :completed="true"
              readonly
            />
          </div>
        </template>
      </template>

      <!-- FAB (only for own profile) -->
      <FabButton
        v-if="isOwnProfile"
        icon="tabler:device-gamepad-2"
        :aria-label="'Check-in'"
        :disabled="taskStore.getTasksForCheckIn().length === 0"
        @click="goToControl"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
  import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Icon } from '@iconify/vue'
  import { useAuthStore } from '@/stores/auth-store'
  import { announceToolLoading, registerTrackerTools } from '@/webmcp/registry'
  import { useTaskStore } from '@/stores/task-store'
  import { useLocale } from '@/composables/use-locale'
  import TaskCard from '@/components/TaskCard.vue'
  import GlobalProgress from '@/components/GlobalProgress.vue'
  import FabButton from '@/components/FabButton.vue'
  import { isTaskCompleted, type Task } from '@/models/task'

  interface PublicUser {
    id: string
    displayName: string
    avatarUrl: string | null
  }

  interface Profile {
    user: PublicUser
    tasks: Task[]
    isOwner: boolean
  }

  const { t: translate } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const authStore = useAuthStore()
  const taskStore = useTaskStore()
  const { locale, setLocale, syncLocaleFromUser } = useLocale()

  const profile = ref<Profile | null>(null)
  const error = ref<string | null>(null)
  const showShareModal = ref(false)
  const copied = ref(false)
  const toolsOwner = ref<string | null>(null)
  let loadId = 0

  // Check if this is own profile based on authStore (before profile loads)
  const isLikelyOwnProfile = computed(() => {
    const userId = route.params.userId as string
    return authStore.user?.id === userId
  })

  // Show loading only on initial app load
  // For own profile: wait for both authStore and taskStore
  // For public profile: only wait for authStore (taskStore won't be fetched)
  const shouldShowLoading = computed(() => {
    if (error.value) {return false}
    if (!authStore.hasFetched) {return true}
    if (isLikelyOwnProfile.value && !taskStore.hasFetched) {return true}
    return false
  })

  const isOwnProfile = computed(() => profile.value?.isOwner ?? false)

  const errorText = computed(() => {
    switch (error.value) {
      case 'not-found': {
        return translate('profile.userNotFound')
      }
      case 'load-error': {
        return translate('profile.loadError')
      }
      case 'network': {
        return translate('profile.networkError')
      }
      default: {
        return error.value
      }
    }
  })

  // For own profile, use taskStore; for public profile, use profile.tasks
  const activeTasks = computed(() => {
    if (isOwnProfile.value) {
      return taskStore.sortedActiveTasks
    }
    const tasks = profile.value?.tasks.filter(task => !isTaskCompleted(task)) ?? []
    // Sort public profile tasks: check-in enabled first, then by updatedAt (desc)
    return tasks.toSorted((taskA, taskB) => {
      // Priority 1: Tasks that require check-in
      if (taskA.checkInEnabled && !taskB.checkInEnabled) {
        return -1
      }
      if (!taskA.checkInEnabled && taskB.checkInEnabled) {
        return 1
      }

      // Priority 2: Recently updated (desc)
      const aUpdated = new Date(taskA.updatedAt).getTime()
      const bUpdated = new Date(taskB.updatedAt).getTime()
      return bUpdated - aUpdated
    })
  })

  const completedTasks = computed(() => {
    if (isOwnProfile.value) {
      return taskStore.sortedCompletedTasks
    }
    const tasks = profile.value?.tasks.filter(task => isTaskCompleted(task)) ?? []
    // Sort completed tasks by updatedAt (desc)
    return tasks.toSorted((taskA, taskB) => {
      const aUpdated = new Date(taskA.updatedAt).getTime()
      const bUpdated = new Date(taskB.updatedAt).getTime()
      return bUpdated - aUpdated
    })
  })

  // All tasks for global progress calculation
  const allTasks = computed(() => {
    if (isOwnProfile.value) {
      return taskStore.tasks
    }
    return profile.value?.tasks ?? []
  })

  watch(() => {
    const owner = toolsOwner.value
    return owner && owner === authStore.user?.id && owner === route.params.userId ? owner : null
  }, (owner, _previous, onCleanup) => {
    if (!owner) {
      return
    }

    const unregister = registerTrackerTools(async signal => {
      const { createTaskTools } = await import('@/webmcp/task-tools')
      return createTaskTools({
        owner,
        signal,
        store: taskStore,
        confirmDelete(kind, label) {
          const message = translate(`profile.confirmAgentDelete.${kind}`, { label })
          return globalThis.confirm(message)
        },
      })
    })
    if (unregister) {
      onCleanup(unregister)
    }
  }, { flush: 'sync' })

  async function loadProfile() {
    loadId += 1
    const currentLoad = loadId
    toolsOwner.value = null
    const userId = route.params.userId as string
    error.value = null

    try {
      const response = await fetch(`/api/users/${userId}/profile`)

      if (currentLoad !== loadId) {
        return
      }
      if (response.status === 404) {
        error.value = 'not-found'
        return
      }

      if (response.status === 403) {
        error.value = 'private'
        return
      }

      if (!response.ok) {
        error.value = 'load-error'
        return
      }

      const loaded: Profile = await response.json()
      if (currentLoad !== loadId || loaded.user.id !== route.params.userId) {
        return
      }
      if (loaded.isOwner) {
        if (authStore.user?.id !== userId) {
          error.value = 'load-error'
          return
        }
        taskStore.loadProfileTasks(loaded.tasks)
        toolsOwner.value = userId
      }
      profile.value = loaded
    } catch {
      if (currentLoad === loadId) {
        error.value = 'network'
      }
    }
  }

  async function initialiseProfile() {
    await authStore.fetchMe()
    syncLocaleFromUser()

    // If this is own profile and we have cached data, initialize profile immediately
    // This prevents loading flash on navigation back from other pages
    if (isLikelyOwnProfile.value && taskStore.tasks.length > 0 && authStore.user) {
      profile.value = {
        user: {
          id: authStore.user.id,
          displayName: authStore.user.displayName,
          avatarUrl: authStore.user.avatarUrl,
        },
        tasks: taskStore.tasks,
        isOwner: true,
      }
    }

    await loadProfile()
  }

  onMounted(() => {
    const ready = initialiseProfile()
    announceToolLoading(ready)
    return ready
  })

  onUnmounted(() => {
    loadId += 1
  })

  // Reload profile when userId changes
  watch(() => route.params.userId, () => {
    const ready = loadProfile()
    announceToolLoading(ready)
  })

  function goToAddTask() {
    router.push({ name: 'add-task' })
  }

  function goToControl() {
    router.push({ name: 'control' })
  }

  async function handleDelete(taskId: string) {
    if (confirm(translate('profile.deleteTask'))) {
      await taskStore.removeTask(taskId)
    }
  }

  function toggleShare() {
    showShareModal.value = true
  }

  async function handlePublicToggle(event: Event) {
    const isPublic = (event.target as HTMLInputElement).checked
    await authStore.setPublic(isPublic)
  }

  async function copyShareLink() {
    if (authStore.shareUrl) {
      await navigator.clipboard.writeText(authStore.shareUrl)
      copied.value = true
      setTimeout(() => {
        copied.value = false
      }, 2000)
    }
  }

  async function handleLogout() {
    await authStore.logout()
    router.push({ name: 'home' })
  }
</script>

<style module>
  .container {
    padding: 16px;
  }

  .loading {
    text-align: center;
    padding: 60px;
    color: var(--color-text-secondary);
  }

  .loadingTasks {
    text-align: center;
    padding: 40px;
    color: var(--color-text-secondary);
  }

  .error {
    text-align: center;
    padding: 60px 20px;
  }

  .errorIcon {
    width: 48px;
    height: 48px;
    margin-bottom: 16px;
    color: var(--color-text-secondary);
  }

  .errorText {
    font-size: 1.125rem;
    color: var(--color-text);
    margin: 0 0 24px;
  }

  .homeLink {
    display: inline-block;
    padding: 12px 24px;
    background: var(--color-primary);
    color: white;
    text-decoration: none;
    border-radius: 8px;
    font-weight: 600;
  }

  .loginBtn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 14px 24px;
    font-size: 1rem;
    font-weight: 600;
    border: none;
    border-radius: 12px;
    background: #9146ff;
    color: white;
    cursor: pointer;
    transition: transform 0.1s, box-shadow 0.2s;
  }

  .loginBtn:hover {
    box-shadow: 0 4px 16px rgba(145, 70, 255, 0.4);
  }

  .loginBtn:active {
    transform: scale(0.98);
  }

  .twitchIcon {
    width: 20px;
    height: 20px;
  }

  .visitorCta {
    margin-top: 16px;
  }

  .myGoalsLink {
    display: inline-block;
    padding: 12px 24px;
    font-size: 1rem;
    font-weight: 600;
    border: 2px solid var(--color-primary);
    border-radius: 12px;
    background: transparent;
    color: var(--color-primary);
    text-decoration: none;
    transition: background 0.2s, color 0.2s;
  }

  .myGoalsLink:hover {
    background: var(--color-primary);
    color: white;
  }

  .visitorControls {
    position: fixed;
    top: 16px;
    right: 16px;
    display: flex;
    align-items: center;
    gap: 8px;
    z-index: 50;
  }

  .visitorLanguageSelector {
    display: flex;
    gap: 4px;
    background: var(--color-surface);
    border-radius: 8px;
    padding: 4px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .visitorLangBtn {
    padding: 6px 10px;
    font-size: 0.75rem;
    font-weight: 600;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition: all 0.2s;
  }

  .visitorLangBtn:hover {
    background: var(--color-background);
    color: var(--color-text);
  }

  .visitorLangActive {
    background: var(--color-primary-bg);
    color: var(--color-primary);
  }

  .compactLoginBtn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 8px;
    background: #9146ff;
    color: white;
    cursor: pointer;
    transition: transform 0.1s, box-shadow 0.2s;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .compactLoginBtn:hover {
    box-shadow: 0 4px 12px rgba(145, 70, 255, 0.4);
    transform: translateY(-1px);
  }

  .compactLoginBtn:active {
    transform: scale(0.95);
  }

  .twitchIconSmall {
    width: 18px;
    height: 18px;
  }

  .myGoalsLink {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    font-size: 1.25rem;
    font-weight: 600;
    border-radius: 8px;
    background: var(--color-surface);
    color: var(--color-primary);
    text-decoration: none;
    transition: background 0.2s, transform 0.1s;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .myGoalsLink:hover {
    background: var(--color-primary-bg);
    transform: translateY(-1px);
  }

  .header {
    text-align: center;
    margin-bottom: 24px;
  }

  .userBar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
    min-height: 40px;
  }

  .userInfo {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .avatarSmall {
    width: 32px;
    height: 32px;
    border-radius: 50%;
  }

  .userName {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--color-text);
  }

  .userActions {
    display: flex;
    gap: 8px;
  }

  .shareBtn {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 6px 10px;
    border: none;
    border-radius: 8px;
    background: var(--color-surface);
    cursor: pointer;
  }

  .settingsIcon {
    width: 20px;
    height: 20px;
    color: var(--color-text);
  }

  .logoutBtn {
    padding: 6px 12px;
    font-size: 0.75rem;
    border: none;
    border-radius: 8px;
    background: var(--color-surface);
    color: var(--color-text-secondary);
    cursor: pointer;
  }

  .avatar {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    margin-bottom: 12px;
  }

  .title {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--color-text);
  }

  .subtitle {
    margin: 4px 0 0;
    font-size: 0.875rem;
    color: var(--color-text-secondary);
  }

  .settingsModal {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
    padding: 16px;
  }

  .settingsContent {
    position: relative;
    background: var(--color-surface);
    border-radius: 16px;
    padding: 20px;
    width: 100%;
    max-width: 360px;
  }

  .modalCloseBtn {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 6px;
    background: var(--color-background);
    color: var(--color-text-secondary);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
    padding: 0;
  }

  .closeIcon {
    width: 16px;
    height: 16px;
  }

  .modalCloseBtn:hover {
    background: var(--color-border);
    color: var(--color-text);
  }

  .settingsTitle {
    margin: 0 0 16px;
    font-size: 1.125rem;
    font-weight: 600;
    text-align: center;
  }

  .settingsSection {
    margin-bottom: 12px;
    padding: 12px;
    background: var(--color-background);
    border-radius: 8px;
  }

  .settingsSection:last-of-type {
    margin-bottom: 0;
  }

  .sectionTitle {
    margin: 0 0 8px;
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--color-text-secondary);
  }

  .shareToggle {
    margin-bottom: 8px;
  }

  .toggleLabel {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }

  .toggleLabel input {
    width: 18px;
    height: 18px;
    cursor: pointer;
    flex-shrink: 0;
  }

  .toggleText {
    font-size: 0.8125rem;
  }

  .shareLink {
    display: flex;
    gap: 8px;
  }

  .shareLinkInput {
    flex: 1;
    padding: 8px;
    font-size: 0.7rem;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: var(--color-surface);
    color: var(--color-text);
  }

  .copyBtn {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px 10px;
    border: none;
    border-radius: 6px;
    background: var(--color-primary);
    cursor: pointer;
  }

  .copyIcon {
    width: 16px;
    height: 16px;
    color: white;
  }

  .languageButtons {
    display: flex;
    gap: 8px;
  }

  .langBtn {
    flex: 1;
    padding: 8px 12px;
    font-size: 0.8125rem;
    font-weight: 500;
    border: 2px solid var(--color-border);
    border-radius: 6px;
    background: var(--color-surface);
    color: var(--color-text-secondary);
    cursor: pointer;
    transition: all 0.2s;
  }

  .langBtn:hover {
    border-color: var(--color-primary);
    color: var(--color-text);
  }

  .langActive {
    border-color: var(--color-primary);
    background: var(--color-primary-bg);
    color: var(--color-primary);
  }

  .actions {
    display: flex;
    justify-content: center;
    margin-bottom: 24px;
  }

  .addTaskBtn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 24px;
    font-size: 1rem;
    font-weight: 600;
    border: 2px solid var(--color-primary);
    border-radius: 12px;
    cursor: pointer;
    transition: transform 0.1s, background 0.2s, color 0.2s;
    background: transparent;
    color: var(--color-primary);
  }

  .addTaskBtn:hover {
    background: var(--color-primary);
    color: white;
  }

  .addTaskIcon {
    width: 20px;
    height: 20px;
  }

  .addTaskBtn:active {
    transform: scale(0.98);
  }

  .empty {
    text-align: center;
    padding: 40px;
  }

  .emptyText {
    margin: 0;
    font-size: 1.25rem;
    color: var(--color-text);
  }

  .emptyHint {
    margin: 8px 0 0;
    font-size: 0.875rem;
    color: var(--color-text-secondary);
  }

  .sectionTitle {
    margin: 32px 0 16px;
    font-size: 1.125rem;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .taskList {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }


</style>
