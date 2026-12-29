<template>
  <div :class="$style.wizard">
    <!-- Progress indicator -->
    <div :class="$style.stepIndicator">
      <span>{{ step }} / {{ total }}</span>
    </div>

    <!-- Task card -->
    <TaskDetailsCard :task="task" />

    <!-- Value input for progress tasks -->
    <div v-if="progressTask" :class="$style.valueInput">
      <label :class="$style.valueLabel">
        {{ $t('checkIn.howMuchToday', { unit: progressTask.unit }) }}
      </label>
      <input
        v-model.number="inputValue"
        :class="$style.input"
        type="number"
        min="0"
        :placeholder="$t('checkIn.enterAmount', { unit: progressTask.unit })"
        :disabled="isProcessing"
        autofocus
      />
      <div :class="$style.valueActions">
        <button :class="$style.skipBtn" :disabled="isProcessing" @click="submit(false)">
          {{ $t('common.skip') }}
        </button>
        <button
          :class="$style.confirmBtn"
          :disabled="cannotRecord"
          @click="submit(true, inputValue)"
        >
          {{ $t('checkIn.record') }}
        </button>
      </div>
    </div>

    <!-- Yes/No buttons -->
    <div v-else :class="$style.actions">
      <p :class="$style.question">{{ $t('checkIn.question') }}</p>
      <div :class="$style.buttons">
        <button :class="$style.noBtn" data-testid="checkin-no" :disabled="isProcessing" @click="submit(false)">
          <Icon icon="tabler:x" :class="$style.btnIcon" /> {{ $t('common.no') }}
        </button>
        <button :class="$style.yesBtn" data-testid="checkin-yes" :disabled="isProcessing" @click="handleYes">
          <Icon icon="tabler:check" :class="$style.btnIcon" /> {{ $t('common.yes') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref, computed } from 'vue'
  import { Icon } from '@iconify/vue'
  import { isProgressTask, type Task } from '@/models/task'
  import TaskDetailsCard from '@/components/TaskDetailsCard.vue'

  interface Props {
    task: Task
    step: number
    total: number
    onCheckIn: (taskId: string, completed: boolean, value?: number) => Promise<void>
  }

  const { task, onCheckIn } = defineProps<Props>()
  const inputValue = ref<number>()
  const showValueInput = ref(false)
  const isProcessing = ref(false)
  const progressTask = computed(() => showValueInput.value && isProgressTask(task) ? task : null)
  const cannotRecord = computed(() => !inputValue.value || inputValue.value <= 0 || isProcessing.value)

  async function submit(completed: boolean, value?: number) {
    if (isProcessing.value) {return}
    isProcessing.value = true
    try {
      await onCheckIn(task.id, completed, value)
    } finally {
      isProcessing.value = false
    }
  }

  async function handleYes() {
    if (isProgressTask(task)) {
      showValueInput.value = true
      return
    }
    await submit(true)
  }
</script>

<style module>
  .wizard {
    display: flex;
    flex-direction: column;
    gap: 24px;
    width: 100%;
    max-width: 400px;
    margin: 0 auto;
  }

  .stepIndicator {
    text-align: center;
    font-size: 0.875rem;
    color: var(--color-text-secondary);
  }

  .actions {
    text-align: center;
  }

  .question {
    margin: 0 0 16px;
    font-size: 1.125rem;
    font-weight: 500;
    color: var(--color-text);
  }

  .buttons {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .noBtn,
  .yesBtn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 16px 24px;
    font-size: 1.125rem;
    font-weight: 600;
    border: none;
    border-radius: 12px;
    cursor: pointer;
    transition: transform 0.1s, opacity 0.2s;
  }

  .btnIcon {
    width: 20px;
    height: 20px;
  }

  .noBtn:active,
  .yesBtn:active {
    transform: scale(0.98);
  }

  .noBtn {
    background: var(--color-danger-bg);
    color: var(--color-danger);
  }

  .noBtn:hover {
    opacity: 0.9;
  }

  .yesBtn {
    background: var(--color-success);
    color: white;
  }

  .yesBtn:hover {
    opacity: 0.9;
  }

  .valueInput {
    background: var(--color-surface);
    border-radius: 16px;
    padding: 24px;
    text-align: center;
  }

  .valueLabel {
    display: block;
    margin-bottom: 16px;
    font-size: 1rem;
    font-weight: 500;
    color: var(--color-text);
  }

  .input {
    width: 100%;
    padding: 14px 16px;
    font-size: 1.25rem;
    text-align: center;
    border: 2px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg);
    color: var(--color-text);
  }

  .input:focus {
    outline: none;
    border-color: var(--color-primary);
  }

  .valueActions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 16px;
  }

  .skipBtn,
  .confirmBtn {
    padding: 14px 20px;
    font-size: 1rem;
    font-weight: 600;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    transition: opacity 0.2s;
  }

  .skipBtn {
    background: var(--color-border);
    color: var(--color-text);
  }

  .confirmBtn {
    background: var(--color-primary);
    color: white;
  }

  .confirmBtn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
