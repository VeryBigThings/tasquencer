import { convexTest } from 'convex-test'
import { vi, it } from 'vitest'
import schema from '../schema'
import type { Id } from '../_generated/dataModel'
import { register as registerAuthorization } from '@repo/tasquencer/components/authorization/test'
import { register as registerAudit } from '@repo/tasquencer/components/audit/test'

export const modules = import.meta.glob('../**/*.*s')

export function setup() {
  const t = convexTest(schema, modules)
  registerAuthorization(t, 'tasquencerAuthorization')
  registerAudit(t, 'tasquencerAudit')
  return t
}

export type TestContext = ReturnType<typeof setup>

/**
 * Wait for scheduled functions to complete
 */
export async function waitForFlush(t: TestContext) {
  await vi.advanceTimersByTimeAsync(1000)
  await t.finishInProgressScheduledFunctions()
}

/**
 * Create a test user
 */
export async function createUser(
  t: TestContext,
  userData?: Partial<{ name: string }>,
): Promise<Id<'users'>> {
  return await t.run(async (ctx) => {
    return await ctx.db.insert('users', {
      ...userData,
    })
  })
}

/**
 * Setup contracts authorization (groups and roles)
 * Uses the authSetup internal mutation to create groups and roles
 */
export async function setupContractsAuthorization(
  t: TestContext,
): Promise<void> {
  const { internal } = await import('../_generated/api')
  await t.mutation(
    internal.workflows.contracts.authSetup.setupAuthContractsAuthorization,
    {},
  )
}

// Dummy test to mark this as a test file (prevents Convex deployment)
it('helpers module', () => {})
