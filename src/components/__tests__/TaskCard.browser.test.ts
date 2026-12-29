import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { createPinia } from 'pinia'
import { createMockOneTimeTask } from '@/test-utils/api-mocks'
import { createTestI18n } from '@/test-utils/i18n'
import TaskCard from '../TaskCard.vue'

describe('task card', () => {
  it('aligns the task menu with the bottom right of its button on desktop', async () => {
    await page.viewport(1280, 800)
    const task = createMockOneTimeTask()
    const pinia = createPinia()
    const i18n = createTestI18n()
    const screen = await render(TaskCard, { props: { task }, global: { plugins: [pinia, i18n] } })

    const trigger = screen.getByRole('button', { name: 'Task menu' })
    await trigger.click()

    await expect.element(screen.getByRole('button', { name: 'Edit' })).toBeVisible()

    await document.fonts.ready

    const button = trigger.element().getBoundingClientRect()
    const menu = document.querySelector(':popover-open')?.getBoundingClientRect()

    expect(menu).toMatchObject({ top: button.bottom, right: button.right })
  })
})
