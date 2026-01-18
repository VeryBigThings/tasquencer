import { internalMutation } from '../../../_generated/server'
import { internal } from '../../../_generated/api'
import { v } from 'convex/values'
import {
  insertAgreementVersion,
  getAgreementById,
  updateAgreementCurrentVersion,
  updateAgreementStatus,
  insertReviewProposal,
} from '../db'

/**
 * REASONING FOR THIS FILE:
 * - Internal mutations called by LLM actions (actions.ts)
 * - Store LLM results in database
 * - Complete or fail work items based on LLM success/failure
 * - All mutations are internal-only (not user-callable)
 *
 * FLOW:
 * 1. Work item activity schedules LLM action
 * 2. LLM action calls OpenAI API (async, external)
 * 3. LLM action calls these mutations to store results
 * 4. These mutations complete the work item
 * 5. Workflow continues to next task
 */

/**
 * Store generated agreement content from LLM
 *
 * REASONING:
 * - Called by generateAgreementContent action after successful generation
 * - Creates version 1 with LLM-generated content
 * - Updates agreement to point to new version
 * - Updates agreement status to pending_review (ready for next step)
 * - Completes the work item (workflow advances)
 */
export const storeGeneratedAgreement = internalMutation({
  args: {
    agreementId: v.id('agreements'),
    workItemId: v.id('tasquencerWorkItems'),
    generatedContent: v.string(),
  },
  handler: async (ctx, args) => {
    const agreement = await getAgreementById(ctx.db, args.agreementId)
    if (!agreement) {
      throw new Error('Agreement not found')
    }

    // Get policies and examples that were used for generation
    const policies = await ctx.db
      .query('policyRules')
      .withIndex('by_is_active', (q) => q.eq('isActive', true))
      .collect()

    const examples = await ctx.db
      .query('exampleAgreements')
      .withIndex('by_is_active', (q) => q.eq('isActive', true))
      .collect()

    // Create version 1 with generated content
    const versionId = await insertAgreementVersion(ctx.db, {
      agreementId: args.agreementId,
      versionNumber: 1,
      content: args.generatedContent,
      status: 'ready',
      generatedWithPolicies: policies.map((p) => p._id),
      generatedWithExamples: examples.map((e) => e._id),
      createdAt: Date.now(),
    })

    // Update agreement to point to this version
    await updateAgreementCurrentVersion(ctx.db, args.agreementId, versionId)

    // Update agreement status (domain state transition)
    await updateAgreementStatus(ctx.db, args.agreementId, 'pending_review')

    // Complete the work item (workflow advances to next task)
    // REASONING: Use internal API path from generated types
    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalCompleteWorkItem,
      {
        workItemId: args.workItemId,
        args: {
          name: 'generateAgreement',
        },
      },
    )
  },
})

/**
 * Handle generation error from LLM
 *
 * REASONING:
 * - Called by generateAgreementContent action on failure
 * - Resets agreement status back to draft (can retry)
 * - Fails the work item with error message
 * - Workflow handles failure based on task policy
 */
export const handleGenerationError = internalMutation({
  args: {
    agreementId: v.id('agreements'),
    workItemId: v.id('tasquencerWorkItems'),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    // Reset agreement status (allow retry)
    await updateAgreementStatus(ctx.db, args.agreementId, 'draft')

    // Fail the work item with error details
    // REASONING: Use internal API path from generated types
    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalFailWorkItem,
      {
        workItemId: args.workItemId,
        args: {
          name: 'generateAgreement',
          payload: { error: args.error },
        },
      },
    )
  },
})

/**
 * Store review proposals from LLM
 *
 * REASONING:
 * - Called by reviewClientDraft action after successful LLM review
 * - Stores each proposal as separate database record (not embedded array)
 * - Links proposals to runReview work item for audit trail
 * - Each proposal tracks: type, section, before/after text, rationale, status
 * - Completes the runReview work item (workflow advances to applyProposals)
 */
export const storeReviewProposals = internalMutation({
  args: {
    versionId: v.id('agreementVersions'),
    workItemId: v.id('tasquencerWorkItems'),
    proposals: v.array(
      v.object({
        type: v.union(
          v.literal('addition'),
          v.literal('deletion'),
          v.literal('modification'),
        ),
        section: v.string(),
        originalText: v.optional(v.string()),
        proposedText: v.optional(v.string()),
        rationale: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    console.log('[storeReviewProposals] Storing proposals, count:', args.proposals.length)
    console.log('[storeReviewProposals] For versionId:', args.versionId)

    const version = await ctx.db.get(args.versionId)
    if (!version) {
      throw new Error('Version not found')
    }

    console.log('[storeReviewProposals] Version found, agreementId:', version.agreementId)

    // Store each proposal as separate record
    // REASONING: Separate records allow:
    // - Individual status tracking (accept/reject per proposal)
    // - Better querying (find pending proposals)
    // - Audit trail (when was each proposal reviewed)
    const proposalIds: string[] = []
    for (const proposal of args.proposals) {
      const proposalId = await insertReviewProposal(ctx.db, {
        agreementId: version.agreementId,
        versionId: args.versionId,
        workItemId: args.workItemId,
        type: proposal.type,
        section: proposal.section,
        originalText: proposal.originalText,
        proposedText: proposal.proposedText,
        rationale: proposal.rationale,
        status: 'pending',
        createdAt: Date.now(),
      })
      proposalIds.push(proposalId)
    }

    console.log('[storeReviewProposals] Stored proposals:', proposalIds.length, 'IDs:', proposalIds)

    // Complete the runReview work item
    // REASONING: This is the runReview system work item that triggered LLM
    // Completing it advances workflow to applyProposals task
    // NOW proposals exist, so applyProposals can work correctly
    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalCompleteWorkItem,
      {
        workItemId: args.workItemId,
        args: {
          name: 'runReview',
        },
      },
    )
  },
})

/**
 * Handle review error from LLM
 *
 * REASONING:
 * - Called by reviewClientDraft action on LLM failure
 * - Fails the runReview work item (system task)
 * - Workflow will fail by default (unless task policy handles it)
 * - User can see error in workflow state
 */
export const handleReviewError = internalMutation({
  args: {
    versionId: v.id('agreementVersions'),
    workItemId: v.id('tasquencerWorkItems'),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    // Fail the runReview work item with error details
    // REASONING: This is the runReview system work item that triggered LLM
    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalFailWorkItem,
      {
        workItemId: args.workItemId,
        args: {
          name: 'runReview',
          payload: { error: args.error },
        },
      },
    )
  },
})
