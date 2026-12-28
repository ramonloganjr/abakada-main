import { test as base, expect } from '@playwright/test'

/**
 * A returning visitor on our site alone: the consent banner and first-visit role
 * picker are out of the way, and other sites (analytics, the footer's vote
 * widget) are blocked. Besides being noise, live analytics makes Playwright lose
 * track of a page on its second navigation, although the page itself is fine.
 */
export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    await context.route((url) => url.origin !== new URL(baseURL).origin, (route) => route.abort())
    await context.addInitScript(() => {
      localStorage.setItem('abakada-consent', 'denied')
      if (!localStorage.getItem('abakada_onboarding_role')) localStorage.setItem('abakada_onboarding_role', 'student')
    })
    await use(context)
  },
})

export { expect }
