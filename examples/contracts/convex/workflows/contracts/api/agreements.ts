import { query, mutation } from '../../../_generated/server'
import { api } from '../../../_generated/api'
import { v } from 'convex/values'
import { assertUserHasScope } from '../../../authorization'
import {
  listAgreements,
  getAgreementById,
  listVersionsForAgreement,
} from '../db'
import { getWorkflowTaskStates } from './workflow'

/**
 * REASONING FOR THIS FILE:
 * - Provides user-facing queries and mutations for agreements
 * - All operations require 'contracts:staff' scope (base authorization)
 * - Combines domain data with workflow state for UI consumption
 * - initializeRootWorkflow wrapper for convenient agreement creation
 */

/**
 * List all agreements with optional filters
 *
 * REASONING:
 * - Returns all agreements user has access to (scope-checked)
 * - Supports filtering by status and client name for UI tables
 * - Does NOT include workflow state (keep queries lightweight)
 */
export const listAllAgreements = query({
  args: {
    status: v.optional(
      v.union(
        v.literal('draft'),
        v.literal('generating'),
        v.literal('pending_review'),
        v.literal('in_review'),
        v.literal('approved'),
        v.literal('rejected'),
      ),
    ),
    clientName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Require base contracts staff scope
    await assertUserHasScope(ctx, 'contracts:staff')

    return await listAgreements(ctx.db, {
      status: args.status,
      clientName: args.clientName,
    })
  },
})

/**
 * Get single agreement with versions and workflow state
 *
 * REASONING:
 * - Returns complete agreement context for detail view
 * - Includes versions for timeline display
 * - Includes workflow task states for UI buttons/progress
 * - This is a UI query, so checking workflow state is acceptable
 */
export const getAgreement = query({
  args: { agreementId: v.id('agreements') },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:staff')

    const agreement = await getAgreementById(ctx.db, args.agreementId)
    if (!agreement) {
      return null
    }

    // Get versions for timeline
    const versions = await listVersionsForAgreement(ctx.db, args.agreementId)

    // Get workflow state for UI (task states show which steps are active/complete)
    const taskStates = await getWorkflowTaskStates(ctx.db, {
      workflowName: 'contractAgreement',
      workflowId: agreement.workflowId,
    })

    return {
      agreement,
      versions,
      taskStates, // UI uses this for progress indicators and button states
    }
  },
})

/**
 * Create new agreement (initializes workflow)
 *
 * REASONING:
 * - Wrapper around initializeRootWorkflow for convenience
 * - User provides business data (title, client, type)
 * - System creates agreement AND starts workflow in one call
 * - Returns workflowId (which maps 1:1 to agreement)
 */
export const createAgreement = mutation({
  args: {
    title: v.string(),
    clientName: v.string(),
    agreementType: v.union(
      v.literal('msa'),
      v.literal('sow'),
      v.literal('nda'),
      v.literal('other'),
    ),
  },
  handler: async (ctx, args): Promise<string> => {
    await assertUserHasScope(ctx, 'contracts:staff')

    // Initialize workflow (which creates the agreement via workflow actions)
    // REASONING: Use generated API path, not direct function import
    const workflowId = await ctx.runMutation(
      api.workflows.contracts.api.workflow.initializeRootWorkflow,
      {
        payload: {
          title: args.title,
          clientName: args.clientName,
          agreementType: args.agreementType,
        },
      },
    )

    return workflowId
  },
})
