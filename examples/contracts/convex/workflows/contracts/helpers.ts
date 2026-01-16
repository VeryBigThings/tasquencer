import { Authorization } from '../../tasquencer'

/**
 * Factory-generated helpers for contracts work item metadata
 * Provides type-safe functions for claiming, querying, and managing work items
 */
export const ContractsWorkItemHelpers =
  Authorization.workItemMetadataHelpersForTable('contractsWorkItems')

/**
 * Helper functions available from ContractsWorkItemHelpers:
 *
 * - claimWorkItem(ctx, workItemId, userId)
 * - claimWorkItemAsAgent(db, workItemId)
 * - releaseWorkItem(db, workItemId)
 * - getWorkItemMetadata(db, workItemId)
 * - canUserClaimWorkItem(ctx, userId, workItemId)
 * - getAvailableWorkItemsForUser(ctx, userId)
 * - getAvailableAgentWorkItems(db)
 * - getAvailableWorkItemsByWorkflow(ctx, userId, workflowName)
 * - getClaimedWorkItemsByUser(db, userId)
 * - getWorkItemsForGroupAndDescendants(ctx, groupId)
 * - isUserInAssignedGroup(ctx, userId, workItemId)
 * - canUserViewWorkItem(ctx, userId, workItemId)
 */
