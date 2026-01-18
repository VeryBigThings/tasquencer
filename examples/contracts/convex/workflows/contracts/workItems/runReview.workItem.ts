import { Builder } from '../../../tasquencer'
import { internal } from '../../../_generated/api'
import { z } from 'zod'
import {
  getAgreementByWorkflowId,
  getLatestVersionForAgreement,
  listActivePolicyRules,
} from '../db'
import invariant from 'tiny-invariant'
import { initializeContractsWorkItemAuth } from './helpersAuth'

/**
 * REASONING FOR THIS WORK ITEM:
 * - System work item that runs automatically (no user interaction)
 * - Triggered after uploadClientDraft completes
 * - Runs LLM review on the latest version
 * - Stores proposals in database
 * - Completes when LLM finishes (via callback mutation)
 * - This ensures applyProposals task only starts when proposals exist
 */

// Work item with actions for auto-trigger pattern
const runReviewActions = Builder.workItemActions()
  .start(z.never(), async ({ workItem }) => {
    await workItem.start()
  })
  .complete(z.never(), async ({ workItem }) => {
    // REASONING: Completed by LLM callback (api/llm.ts)
    await workItem.complete()
  })

export const runReviewWorkItem = Builder.workItem('runReview')
  .withActions(runReviewActions)
  .withActivities({
    onInitialized: async ({ workItem }) => {
      console.log('[runReview] Work item initialized, auto-starting...')
      // Auto-start when initialized
      // REASONING: System task, no user interaction needed
      workItem.start({})
    },

    onStarted: async ({ workItem, mutationCtx, parent, registerScheduled }) => {
      console.log('[runReview] Work item started, scheduling LLM review action...')

      try {
        // REASONING: In work item activities, workItem.id IS available
        const workItemId = workItem.id

        // Get agreement and latest version
        const agreement = await getAgreementByWorkflowId(
          mutationCtx.db,
          parent.workflow.id,
        )
        invariant(agreement, 'AGREEMENT_NOT_FOUND')

        console.log('[runReview] Agreement found:', agreement._id)

        const latestVersion = await getLatestVersionForAgreement(
          mutationCtx.db,
          agreement._id,
        )
        invariant(latestVersion, 'NO_VERSION_TO_REVIEW')

        console.log('[runReview] Latest version to review:', latestVersion._id, 'v' + latestVersion.versionNumber)
        console.log('[runReview] Client draft text length:', latestVersion.content.length)

        // Get active policies for review
        const policies = await listActivePolicyRules(mutationCtx.db)
        if (policies.length === 0) {
          throw new Error('No active policy rules found. Cannot review draft.')
        }

        console.log('[runReview] Policies for review:', policies.length)

        // Schedule LLM review action
        // REASONING: registerScheduled ties this to work item lifecycle
        // If work item fails/cancels, scheduled action is auto-canceled
        await registerScheduled(
          mutationCtx.scheduler.runAfter(
            0,
            internal.workflows.contracts.actions.reviewClientDraft,
            {
              versionId: latestVersion._id,
              workItemId,
              clientDraftText: latestVersion.content,
              policyTexts: policies.map((p) => p.extractedText),
            },
          ),
        )

        console.log('[runReview] LLM review action scheduled successfully')
      } catch (error) {
        console.error('[runReview] ERROR in onStarted:', error)
        console.error('[runReview] Error details:', {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        })
        throw error
      }
    },
  })

// Task with activities for initialization
export const runReviewTask = Builder.task(runReviewWorkItem).withActivities({
  onEnabled: async ({ workItem, mutationCtx, parent }) => {
    try {
      console.log('[runReview] Task enabled, initializing...')

      // Get agreement from parent workflow
      const agreement = await getAgreementByWorkflowId(
        mutationCtx.db,
        parent.workflow.id,
      )
      invariant(agreement, 'AGREEMENT_NOT_FOUND')

      console.log('[runReview] Agreement found:', agreement._id, agreement.title)

      // Get latest version (uploaded by previous task)
      const latestVersion = await getLatestVersionForAgreement(
        mutationCtx.db,
        agreement._id,
      )
      invariant(latestVersion, 'NO_VERSION_UPLOADED')

      console.log('[runReview] Latest version found:', latestVersion._id, 'v' + latestVersion.versionNumber)

      // Initialize work item
      const workItemId = await workItem.initialize()
      console.log('[runReview] Work item initialized:', workItemId)

      // Initialize work item metadata with authorization
      // No scope required - this is an automatic system task
      await initializeContractsWorkItemAuth(mutationCtx, workItemId, {
        scope: 'contracts:admin:write', // System task, but needs a scope for metadata
        agreementId: agreement._id,
        payload: {
          type: 'runReview',
          taskName: `Review Agreement: ${agreement.title}`,
          priority: 'routine',
          versionId: latestVersion._id,
        },
      })

      console.log('[runReview] Metadata initialized successfully')
      // Work item's onInitialized will auto-start
      // Work item's onStarted will schedule LLM review
    } catch (error) {
      console.error('[runReview] ERROR in onEnabled:', error)
      console.error('[runReview] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      throw error
    }
  },
})
