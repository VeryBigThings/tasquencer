import type { MutationCtx } from '../../../_generated/server'
import type { Id } from '../../../_generated/dataModel'
import { authComponent } from '../../../auth'
import { ConstraintViolationError } from '@repo/tasquencer'
import { ContractsWorkItemHelpers } from '../helpers'

/**
 * Assertion helper for authenticated users
 */
export function assertAuthenticatedUser(
  authUser: unknown,
  context: Record<string, unknown> = {},
): asserts authUser is NonNullable<typeof authUser> {
  if (!authUser) {
    throw new ConstraintViolationError('AUTHENTICATION_REQUIRED', {
      workflow: 'contracts',
      ...context,
    })
  }
}

/**
 * Helper function to authenticate, claim, and start a work item.
 * This encapsulates the common pattern used across all contracts work items.
 *
 * @param mutationCtx - The mutation context
 * @param workItem - The work item handle with id and start method
 * @throws Error if user is not authenticated
 */
export async function startAndClaimWorkItem(
  mutationCtx: MutationCtx,
  workItem: { id: Id<'tasquencerWorkItems'>; start: () => Promise<void> },
): Promise<void> {
  const authUser = await authComponent.safeGetAuthUser(mutationCtx)
  assertAuthenticatedUser(authUser, {
    operation: 'startAndClaimWorkItem',
    workItemId: workItem.id,
  })

  const userId = authUser.userId as Id<'users'>
  try {
    await ContractsWorkItemHelpers.claimWorkItem(mutationCtx, workItem.id, userId)
  } catch (error) {
    if (error instanceof ConstraintViolationError) {
      throw error
    }

    throw new ConstraintViolationError('WORK_ITEM_CLAIM_FAILED', {
      workItemId: workItem.id,
      reason: error instanceof Error ? error.message : String(error),
    })
  }

  // Claim and start run inside the same mutation transaction
  // Any throw rolls back both operations
  await workItem.start()
}
