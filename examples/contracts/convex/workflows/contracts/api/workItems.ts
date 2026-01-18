import { query } from '../../../_generated/server'
import { v } from 'convex/values'
import { assertUserHasScope } from '../../../authorization'
import { ContractsWorkItemHelpers } from '../helpers'
import { authComponent } from '../../../auth'
import { getAgreementById } from '../db'

/**
 * REASONING FOR THIS FILE:
 * - Provides work queue queries for users to find claimable tasks
 * - Uses factory-generated helpers (ContractsWorkItemHelpers) for authorization
 * - Enriches work items with agreement context for UI display
 * - All queries require contracts:staff scope
 */

/**
 * Get available work items for current user
 *
 * REASONING:
 * - Returns only work items the user can claim (based on scopes and groups)
 * - Uses ContractsWorkItemHelpers.getAvailableWorkItemsForUser for auth filtering
 * - Enriches with agreement data so UI can show context
 * - Returns empty array if user not authenticated
 */
export const getContractsWorkQueue = query({
  args: {},
  handler: async (ctx) => {
    await assertUserHasScope(ctx, 'contracts:staff')

    const authUser = await authComponent.safeGetAuthUser(ctx)
    if (!authUser || !authUser.userId) {
      return []
    }

    const userId = authUser.userId as any

    // Get available work items for this user (already filtered by scopes/groups)
    const items = await ContractsWorkItemHelpers.getAvailableWorkItemsForUser(ctx, userId)

    // Enrich with agreement context
    // REASONING: Filter out any null work items (defensive programming)
    const validItems = items.filter(({ workItem }) => workItem !== null)

    return await Promise.all(
      validItems.map(async ({ metadata, workItem }) => {
        const agreement = await getAgreementById(ctx.db, metadata.aggregateTableId)
        return {
          workItemId: workItem!._id,
          workItemState: workItem!.state,
          taskName: metadata.payload.taskName,
          priority: metadata.payload.priority,
          workflowName: metadata.workflowName,
          agreement: agreement
            ? {
                _id: agreement._id,
                title: agreement.title,
                clientName: agreement.clientName,
                agreementType: agreement.agreementType,
                status: agreement.status,
              }
            : null,
        }
      }),
    )
  },
})

/**
 * Get work items claimed by current user
 *
 * REASONING:
 * - Shows "My Tasks" - work items user is currently working on
 * - Uses ContractsWorkItemHelpers.getClaimedWorkItemsByUser
 * - Different from available queue (these are already claimed)
 */
export const getMyClaimedTasks = query({
  args: {},
  handler: async (ctx) => {
    await assertUserHasScope(ctx, 'contracts:staff')

    const authUser = await authComponent.safeGetAuthUser(ctx)
    if (!authUser || !authUser.userId) {
      return []
    }

    const userId = authUser.userId as any

    const items = await ContractsWorkItemHelpers.getClaimedWorkItemsByUser(ctx.db, userId)

    // Enrich with agreement context
    // REASONING: Filter out any null work items (defensive programming)
    const validItems = items.filter(({ workItem }) => workItem !== null)

    return await Promise.all(
      validItems.map(async ({ metadata, workItem }) => {
        const agreement = await getAgreementById(ctx.db, metadata.aggregateTableId)
        return {
          workItemId: workItem!._id,
          workItemState: workItem!.state,
          taskName: metadata.payload.taskName,
          priority: metadata.payload.priority,
          workflowName: metadata.workflowName,
          claimedAt: metadata.claim?.at,
          agreement: agreement
            ? {
                _id: agreement._id,
                title: agreement.title,
                clientName: agreement.clientName,
                agreementType: agreement.agreementType,
                status: agreement.status,
              }
            : null,
        }
      }),
    )
  },
})

/**
 * Get work item metadata by work item ID
 *
 * REASONING:
 * - Fetches specific work item for task detail pages
 * - Returns work item state + metadata + agreement context
 * - Used by UI when user clicks into a task
 */
export const getWorkItemMetadata = query({
  args: { workItemId: v.id('tasquencerWorkItems') },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:staff')

    console.log('[getWorkItemMetadata] Fetching metadata for work item:', args.workItemId)

    const metadata = await ContractsWorkItemHelpers.getWorkItemMetadata(
      ctx.db,
      args.workItemId,
    )

    if (!metadata) {
      console.log('[getWorkItemMetadata] No metadata found for work item:', args.workItemId)
      return null
    }

    console.log('[getWorkItemMetadata] Metadata found, payload:', metadata.payload)

    const workItem = await ctx.db.get(args.workItemId)
    if (!workItem) {
      console.log('[getWorkItemMetadata] Work item not found:', args.workItemId)
      return null
    }

    console.log('[getWorkItemMetadata] Work item state:', workItem.state)

    const agreement = await getAgreementById(ctx.db, metadata.aggregateTableId)

    return {
      workItemId: workItem._id,
      workItemState: workItem.state,
      taskName: metadata.payload.taskName,
      priority: metadata.payload.priority,
      claim: metadata.claim,
      payload: metadata.payload, // Return full payload so tasks can access type-specific fields
      agreement: agreement
        ? {
            _id: agreement._id,
            title: agreement.title,
            clientName: agreement.clientName,
            agreementType: agreement.agreementType,
            status: agreement.status,
          }
        : null,
    }
  },
})
