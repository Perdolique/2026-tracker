<template>
  <article :class="[$style.card, completed && $style.completed]">
    <header :class="$style.header">
      <TypeChip :type="task.type" />
      <div v-if="!readonly" :class="$style.menuWrapper">
        <button
          :class="$style.menuBtn"
          :popovertarget="menuId"
          :disabled="store.agentWriting"
          :aria-label="$t('taskCard.menuLabel')"
        >
          ⋮
        </button>
        <div :id="menuId" popover="auto" :class="$style.dropdown">
          <button :class="$style.dropdownItem" :disabled="store.agentWriting" @click="openEditModal">
            <Icon icon="tabler:pencil" :class="$style.dropdownIcon" /> {{ $t('common.edit') }}
          </button>
          <button :class="[$style.dropdownItem, $style.dangerItem]" :disabled="store.agentWriting" @click="handleDelete">
            <Icon icon="tabler:trash" :class="$style.dropdownIcon" /> {{ $t('common.delete') }}
          </button>
        </div>
      </div>
    </header>

    <h3 :class="$style.title">{{ task.title }}</h3>

    <p v-if="task.description" :class="$style.description">
      {{ task.description }}
    </p>

    <div :class="$style.progressContainer">
      <div :class="$style.progressBar">
        <div
          :class="$style.progressFill"
          :style="{ width: `${progress}%` }"
        />
      </div>
      <span :class="$style.progressText">{{ progressText }}</span>
    </div>

    <!-- Edit Modal -->
    <div v-if="showEditModal" :class="$style.modal" @click.self="closeEditModal">
      <div :class="$style.modalContent">
        <h3 :class="$style.modalTitle">{{ $t('taskCard.editTitle') }}</h3>

        <form :class="$style.modalForm" @submit.prevent="saveChanges">
          <!-- Tab header for daily tasks -->
          <div v-if="isDailyTask(task)" :class="$style.tabHeader">
            <button
              type="button"
              :class="[$style.tabBtn, activeTab === 'general' && $style.tabActive]"
              @click="activeTab = 'general'"
            >
              {{ $t('taskCard.tabGeneral') }}
            </button>
            <button
              type="button"
              :class="[$style.tabBtn, activeTab === 'days' && $style.tabActive]"
              @click="activeTab = 'days'"
            >
              {{ $t('taskCard.tabDays') }} ({{ editForm.completedDates.length }})
            </button>
          </div>

          <!-- Tab header for progress tasks -->
          <div v-if="isProgressTask(task)" :class="$style.tabHeader">
            <button
              type="button"
              :class="[$style.tabBtn, activeTab === 'general' && $style.tabActive]"
              @click="activeTab = 'general'"
            >
              {{ $t('taskCard.tabGeneral') }}
            </button>
            <button
              type="button"
              :class="[$style.tabBtn, activeTab === 'values' && $style.tabActive]"
              @click="activeTab = 'values'"
            >
              {{ $t('taskCard.tabValues') }} ({{ editForm.completedValues.length }})
            </button>
          </div>

          <div :class="$style.modalScrollArea">
            <!-- Daily task: General tab -->
            <template v-if="isDailyTask(task) && activeTab === 'general'">
              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.titleLabel') }}</label>
                <input
                  v-model.trim="editForm.title"
                  :class="$style.input"
                  type="text"
                  required
                />
              </div>

              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.descriptionLabel') }}</label>
                <textarea
                  v-model.trim="editForm.description"
                  :class="$style.textarea"
                  rows="3"
                />
              </div>

              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskCard.goalDays') }}</label>
                <input
                  v-model.number="editForm.targetDays"
                  :class="$style.input"
                  type="number"
                  min="1"
                  required
                />
              </div>
            </template>

            <!-- Days tab content (daily tasks only) -->
            <template v-if="isDailyTask(task) && activeTab === 'days'">
              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskCard.completedDays') }} ({{ editForm.completedDates.length }})</label>

                <div :class="$style.addDateRow">
                  <input
                    v-model="editForm.newDate"
                    :class="$style.input"
                    type="date"
                    :max="todayDate"
                  />
                  <button
                    type="button"
                    :class="$style.addDateBtn"
                    :disabled="!canAddDate"
                    @click="addDate"
                  >
                    +
                  </button>
                </div>

                <div v-if="editForm.completedDates.length > 0" :class="$style.dateList">
                  <div
                    v-for="date in sortedCompletedDates"
                    :key="date"
                    :class="$style.dateRow"
                  >
                    <span :class="$style.dateText">{{ formatDate(date) }}</span>
                    <button
                      type="button"
                      :class="$style.dateRemoveBtn"
                      :disabled="isUpdatingDailyDates"
                      @click="removeDate(date)"
                      :aria-label="$t('taskCard.removeDate')"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div v-else :class="$style.emptyDates">{{ $t('taskCard.noCompletedDays') }}</div>
              </div>
            </template>

            <!-- Progress task: General tab -->
            <template v-if="isProgressTask(task) && activeTab === 'general'">
              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.titleLabel') }}</label>
                <input
                  v-model.trim="editForm.title"
                  :class="$style.input"
                  type="text"
                  required
                />
              </div>

              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.descriptionLabel') }}</label>
                <textarea
                  v-model.trim="editForm.description"
                  :class="$style.textarea"
                  rows="3"
                />
              </div>

              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskCard.goal') }}</label>
                <input
                  v-model.number="editForm.targetValue"
                  :class="$style.input"
                  type="number"
                  min="1"
                  required
                />
              </div>
              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.unit') }}</label>
                <input
                  v-model.trim="editForm.unit"
                  :class="$style.input"
                  type="text"
                  required
                />
              </div>
            </template>

            <!-- Values tab content (progress tasks only) -->
            <template v-if="isProgressTask(task) && activeTab === 'values'">
              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskCard.loggedValues') }} ({{ editForm.completedValues.length }})</label>

                <div :class="$style.addDateRow">
                  <input
                    v-model.number="editForm.newValue"
                    :class="$style.input"
                    type="number"
                    min="0"
                    step="1"
                    :placeholder="$t('taskCard.enterValue')"
                  />
                  <button
                    type="button"
                    :class="$style.addDateBtn"
                    :disabled="!canAddValue"
                    @click="addValue"
                  >
                    +
                  </button>
                </div>

                <div v-if="editForm.completedValues.length > 0" :class="$style.dateList">
                  <div
                    v-for="item in sortedCompletedValues"
                    :key="item.id"
                    :class="$style.dateRow"
                  >
                    <span :class="$style.dateText">{{ formatDateTime(item.date) }} — {{ item.value.toLocaleString() }} {{ editForm.unit }}</span>
                    <button
                      type="button"
                      :class="$style.dateRemoveBtn"
                      @click="removeValue(item.id)"
                      :aria-label="$t('taskCard.removeValue')"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div v-else :class="$style.emptyDates">{{ $t('taskCard.noLoggedValues') }}</div>
              </div>
            </template>

            <!-- One-time task fields -->
            <template v-if="isOneTimeTask(task)">
              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.titleLabel') }}</label>
                <input
                  v-model.trim="editForm.title"
                  :class="$style.input"
                  type="text"
                  required
                />
              </div>

              <div :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskForm.descriptionLabel') }}</label>
                <textarea
                  v-model.trim="editForm.description"
                  :class="$style.textarea"
                  rows="3"
                />
              </div>

              <div :class="$style.formGroup">
                <label :class="$style.checkboxLabel">
                  <input
                    v-model="editForm.isCompleted"
                    type="checkbox"
                    :class="$style.checkbox"
                  />
                  <span>{{ $t('taskCard.markCompleted') }}</span>
                </label>
              </div>

              <div v-if="editForm.isCompleted" :class="$style.formGroup">
                <label :class="$style.label">{{ $t('taskCard.completionDate') }}</label>
                <input
                  v-model="editForm.completedAt"
                  :class="$style.input"
                  type="date"
                  :max="todayDate"
                  required
                />
              </div>
            </template>

          </div>

          <!-- Check-in control (always visible) -->
          <div :class="$style.checkInField">
            <label :class="$style.checkboxLabel">
              <input
                v-model="editForm.checkInEnabled"
                type="checkbox"
                :class="$style.checkbox"
              />
              <span>{{ $t('taskForm.checkInEnabled') }}</span>
            </label>
            <span :class="$style.checkInHint">{{ $t('taskForm.checkInEnabledHint') }}</span>
          </div>

          <div :class="$style.modalActions">
            <button type="button" :class="$style.cancelBtn" @click="closeEditModal">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" :class="$style.saveBtn" :disabled="isSaving">
              {{ isSaving ? $t('common.saving') : $t('common.save') }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
  import { computed, ref, reactive, onUnmounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Icon } from '@iconify/vue'
  import { getTaskProgress, isDailyTask, isProgressTask, isOneTimeTask, type Task, type DailyTask, type ProgressTask } from '@/models/task'
  import { useTaskStore } from '@/stores/task-store'
  import TypeChip from '@/components/TypeChip.vue'
  import { normalizeDescription } from '@/utils/text'

  const { t: translate } = useI18n()

  const props = defineProps<{
    task: Task
    completed?: boolean
    readonly?: boolean
  }>()

  const emit = defineEmits<{
    delete: [taskId: string]
    update: [task: Task]
  }>()

  const store = useTaskStore()

  // Unique ID for popover
  const menuId = computed(() => `menu-${props.task.id}`)

  // Menu state
  const showEditModal = ref(false)
  const isSaving = ref(false)
  const isUpdatingDailyDates = ref(false)
  const activeTab = ref<'general' | 'days' | 'values'>('general')

  // Edit form state
  const editForm = reactive({
    title: '',
    description: '',
    targetDays: 0,
    currentValue: 0,
    targetValue: 0,
    unit: '',
    completedDates: [] as string[],
    completedValues: [] as { id: number; date: string; value: number }[],
    newDate: '',
    newValue: undefined as number | undefined,
    checkInEnabled: false,
    // One-time task fields
    isCompleted: false,
    completedAt: '',
  })

  const progress = computed(() => getTaskProgress(props.task))

  const progressText = computed(() => {
    const {task} = props
    if (isDailyTask(task)) {
      return translate('taskCard.daysProgress', { completed: task.completedDates.length, target: task.targetDays })
    }
    if (isProgressTask(task)) {
      return `${task.currentValue.toLocaleString()} / ${task.targetValue.toLocaleString()} ${task.unit}`
    }
    if (isOneTimeTask(task)) {
      return task.completedAt ? translate('taskCard.completed') : translate('taskCard.notCompleted')
    }
    return ''
  })

  // Date management for daily tasks
  const todayDate = computed(() => new Date().toISOString().split('T')[0])

  const sortedCompletedDates = computed(() =>
    [...editForm.completedDates].toSorted((dateA: string, dateB: string) => dateB.localeCompare(dateA))
  )

  const sortedCompletedValues = computed(() =>
    [...editForm.completedValues].toSorted((itemA, itemB) => itemB.date.localeCompare(itemA.date))
  )

  const canAddDate = computed(() => {
    if (isUpdatingDailyDates.value) {return false}
    const date = editForm.newDate
    if (!date) {return false}
    const today = todayDate.value ?? ''
    if (date > today) {return false}
    if (editForm.completedDates.includes(date)) {return false}
    return true
  })

  const canAddValue = computed(() => {
    const value = editForm.newValue
    return value !== undefined && value !== null && value > 0
  })

  function formatDate(isoDate: string): string {
    const [year, month, day] = isoDate.split('-')
    return `${day}.${month}.${year}`
  }

  function formatDateTime(isoDateTime: string): string {
    // Format: 2026-01-23T18:02:30.000Z -> 2026-01-23 18:02
    const [datePart, timePart] = isoDateTime.split('T')
    const [year, month, day] = (datePart ?? '').split('-')
    const [hours, minutes] = (timePart ?? '').split(':')
    return `${year}-${month}-${day} ${hours}:${minutes}`
  }

  async function addDate() {
    if (!canAddDate.value || !isDailyTask(props.task)) {return}

    const date = editForm.newDate
    if (!date) {return}

    isUpdatingDailyDates.value = true
    try {
      const updated = await store.addDailyCompletionToTask(props.task.id, date)
      if (!updated || !isDailyTask(updated)) {return}

      editForm.completedDates = [...updated.completedDates]
      editForm.newDate = ''
      emit('update', updated)
    } catch {
      // Failed to add date
    } finally {
      isUpdatingDailyDates.value = false
    }
  }

  async function addValue() {
    if (!canAddValue.value || !isProgressTask(props.task)) {return}

    const value = editForm.newValue
    if (value === undefined || value === null) {return}

    try {
      const updated = await store.addProgressValueToTask(props.task.id, { value })
      if (updated && isProgressTask(updated)) {
        // Update local state
        editForm.completedValues = updated.completedValues
        editForm.currentValue = updated.currentValue
        editForm.newValue = undefined
        emit('update', updated)
      }
    } catch {
      // Failed to add value
    }
  }

  async function removeDate(date: string) {
    if (isUpdatingDailyDates.value || !isDailyTask(props.task)) {return}

    isUpdatingDailyDates.value = true
    try {
      const updated = await store.deleteDailyCompletionFromTask(props.task.id, date)
      if (!updated || !isDailyTask(updated)) {return}

      editForm.completedDates = [...updated.completedDates]
      emit('update', updated)
    } catch {
      // Deletion failed
    } finally {
      isUpdatingDailyDates.value = false
    }
  }

  async function removeValue(completionId: number) {
    if (!isProgressTask(props.task)) {return}

    if (!confirm(translate('taskCard.confirmDeleteValue'))) {
      return
    }

    try {
      const updated = await store.deleteProgressValueFromTask(props.task.id, completionId)
      if (!updated || !isProgressTask(updated)) {return}
      // Update local state
      editForm.completedValues = updated.completedValues
      editForm.currentValue = updated.currentValue
      emit('update', updated)
    } catch {
      // Deletion failed
    }
  }

  function hideMenu() {
    const menuEl = document.querySelector(`#${CSS.escape(menuId.value)}`) as HTMLElement | null
    menuEl?.hidePopover()
  }

  function initEditForm() {
    editForm.title = props.task.title
    editForm.description = props.task.description ?? ''
    editForm.newDate = ''
    editForm.newValue = undefined
    editForm.checkInEnabled = props.task.checkInEnabled
    isUpdatingDailyDates.value = false

    if (isDailyTask(props.task)) {
      editForm.targetDays = props.task.targetDays
      editForm.completedDates = [...props.task.completedDates]
    }

    if (isProgressTask(props.task)) {
      editForm.currentValue = props.task.currentValue
      editForm.targetValue = props.task.targetValue
      editForm.unit = props.task.unit
      editForm.completedValues = [...props.task.completedValues]
    }

    if (isOneTimeTask(props.task)) {
      editForm.isCompleted = Boolean(props.task.completedAt)
      editForm.completedAt = props.task.completedAt ?? todayDate.value ?? ''
    }
  }

  function releaseEditor() {
    if (store.editingTaskId === props.task.id) {
      store.editingTaskId = null
    }
  }

  onUnmounted(releaseEditor)

  function openEditModal() {
    if (store.agentWriting) {
      return
    }
    store.editingTaskId = props.task.id
    hideMenu()
    initEditForm()
    activeTab.value = 'general'
    showEditModal.value = true
  }

  function closeEditModal() {
    releaseEditor()
    showEditModal.value = false
  }

  async function saveChanges() {
    if (!editForm.title) {return}

    isSaving.value = true

    let updatedTask: Task = props.task

    if (isDailyTask(props.task)) {
      updatedTask = {
        ...props.task,
        title: editForm.title,
        description: normalizeDescription(editForm.description) || undefined,
        targetDays: editForm.targetDays,
        completedDates: editForm.completedDates,
        checkInEnabled: editForm.checkInEnabled,
      } satisfies DailyTask
    } else if (isProgressTask(props.task)) {
      updatedTask = {
        ...props.task,
        title: editForm.title,
        description: normalizeDescription(editForm.description) || undefined,
        targetValue: editForm.targetValue,
        unit: editForm.unit,
        checkInEnabled: editForm.checkInEnabled,
      } satisfies ProgressTask
    } else if (isOneTimeTask(props.task)) {
      updatedTask = {
        ...props.task,
        title: editForm.title,
        description: normalizeDescription(editForm.description) || undefined,
        checkInEnabled: editForm.checkInEnabled,
        completedAt: editForm.isCompleted ? editForm.completedAt : undefined,
      }
    }

    const result = await store.updateTask(updatedTask)

    if (result) {
      emit('update', result)
      closeEditModal()
    }

    isSaving.value = false
  }

  function handleDelete() {
    hideMenu()
    emit('delete', props.task.id)
  }
</script>

<style module>
  .card {
    background: var(--color-surface);
    border-radius: 12px;
    padding: 16px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .completed .progressFill {
    background: var(--color-success, #22c55e);
  }

  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .menuWrapper {
    position: relative;
  }

  .menuBtn {
    background: none;
    border: none;
    color: var(--color-text-secondary);
    cursor: pointer;
    padding: 4px 12px;
    font-size: 1.25rem;
    font-weight: bold;
    border-radius: 4px;
    transition: background-color 0.2s;
  }

  .menuBtn:hover {
    background: var(--color-hover);
  }

  .dropdown {
    position: absolute;
    position-anchor: auto;
    inset: unset;
    top: anchor(bottom);
    right: anchor(right);
    margin: 0;
    padding: 0;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    overflow: hidden;
    min-width: 160px;
  }

  .dropdown::backdrop {
    background: transparent;
  }

  .dropdownItem {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 12px 16px;
    background: none;
    border: none;
    text-align: left;
    cursor: pointer;
    color: var(--color-text);
    font-size: 0.875rem;
    transition: background-color 0.2s;
  }

  .dropdownIcon {
    width: 16px;
    height: 16px;
  }

  .dropdownItem:hover {
    background: var(--color-hover);
  }

  .dangerItem:hover {
    background: var(--color-danger-bg);
    color: var(--color-danger);
  }

  .title {
    margin: 0 0 8px;
    font-size: 1.125rem;
    font-weight: 600;
    color: var(--color-text);
  }

  .description {
    margin: 0 0 12px;
    font-size: 0.875rem;
    color: var(--color-text-secondary);
    line-height: 1.4;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  .progressContainer {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .progressBar {
    height: 8px;
    background: var(--color-progress-bg);
    border-radius: 4px;
    overflow: hidden;
  }

  .progressFill {
    height: 100%;
    background: var(--color-primary);
    border-radius: 4px;
    transition: width 0.3s ease;
  }

  .progressText {
    font-size: 0.75rem;
    color: var(--color-text-secondary);
    text-align: right;
  }

  /* Modal styles */
  .modal {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
    padding: 16px;
  }

  .modalContent {
    display: flex;
    flex-direction: column;
    background: var(--color-surface);
    border-radius: 16px;
    padding: 24px;
    width: 100%;
    max-width: 400px;
    max-height: 90vh;
  }

  .modalTitle {
    margin: 0 0 20px;
    font-size: 1.25rem;
    font-weight: 600;
    color: var(--color-text);
    flex-shrink: 0;
  }

  .modalForm {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
  }

  .tabHeader {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
    flex-shrink: 0;
  }

  .tabBtn {
    flex: 1;
    padding: 10px 16px;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-background);
    color: var(--color-text-secondary);
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.2s, color 0.2s, border-color 0.2s;
  }

  .tabBtn:hover {
    background: var(--color-hover);
  }

  .tabActive {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: white;
  }

  .tabActive:hover {
    background: var(--color-primary-hover);
  }

  .modalScrollArea {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
    padding-right: 8px;
    margin-right: -8px;
  }

  .formGroup {
    margin-bottom: 16px;
  }

  .label {
    display: block;
    margin-bottom: 6px;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--color-text);
  }

  .input,
  .textarea {
    width: 100%;
    padding: 12px;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    font-size: 1rem;
    background: var(--color-background);
    color: var(--color-text);
    box-sizing: border-box;
  }

  .input:focus,
  .textarea:focus {
    outline: none;
    border-color: var(--color-primary);
  }

  .textarea {
    resize: vertical;
    min-height: 80px;
  }

  .dateList {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 12px;
    max-height: 200px;
    overflow-y: auto;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    padding: 4px;
  }

  .dateRow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    background: var(--color-hover);
    border-radius: 6px;
  }

  .dateText {
    font-size: 0.875rem;
    color: var(--color-text);
  }

  .dateRemoveBtn {
    background: none;
    border: none;
    padding: 4px 8px;
    font-size: 1.25rem;
    line-height: 1;
    color: var(--color-text-secondary);
    cursor: pointer;
    border-radius: 4px;
    transition: background-color 0.2s, color 0.2s;
  }

  .dateRemoveBtn:hover {
    color: var(--color-danger);
    background: var(--color-danger-bg);
  }

  .emptyDates {
    font-size: 0.75rem;
    color: var(--color-text-secondary);
    margin-bottom: 12px;
  }

  .addDateRow {
    display: flex;
    gap: 8px;
  }

  .addDateRow .input {
    flex: 1;
  }

  .addDateBtn {
    width: 44px;
    padding: 12px;
    border: none;
    border-radius: 8px;
    background: var(--color-primary);
    color: white;
    font-size: 1.25rem;
    font-weight: bold;
    cursor: pointer;
    transition: background-color 0.2s;
  }

  .addDateBtn:hover:not(:disabled) {
    background: var(--color-primary-hover);
  }

  .addDateBtn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .modalActions {
    display: flex;
    gap: 12px;
    padding-top: 24px;
    flex-shrink: 0;
    border-top: 1px solid var(--color-border);
    margin-top: 16px;
  }

  .cancelBtn,
  .saveBtn {
    flex: 1;
    padding: 12px 16px;
    border-radius: 8px;
    font-size: 1rem;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.2s;
  }

  .cancelBtn {
    background: var(--color-hover);
    border: none;
    color: var(--color-text);
  }

  .cancelBtn:hover {
    background: var(--color-border);
  }

  .saveBtn {
    background: var(--color-primary);
    border: none;
    color: white;
  }

  .saveBtn:hover:not(:disabled) {
    background: var(--color-primary-hover);
  }

  .saveBtn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .checkInField {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 0;
    background: var(--color-hover);
    border-radius: 8px;
    margin-top: 8px;
  }

  .checkboxLabel {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }

  .checkbox {
    width: 18px;
    height: 18px;
    accent-color: var(--color-primary);
    cursor: pointer;
  }

  .checkInHint {
    font-size: 0.75rem;
    color: var(--color-text-secondary);
    padding-left: 28px;
  }
</style>
