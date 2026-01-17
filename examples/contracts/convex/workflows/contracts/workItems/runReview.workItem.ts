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
      // Auto-start when initialized
      // REASONING: System task, no user interaction needed
      workItem.start({})
    },

    onStarted: async ({ workItem, mutationCtx, parent, registerScheduled }) => {
      // REASONING: In work item activities, workItem.id IS available
      const workItemId = workItem.id

      // Get agreement and latest version
      const agreement = await getAgreementByWorkflowId(
        mutationCtx.db,
        parent.workflow.id,
      )
      invariant(agreement, 'AGREEMENT_NOT_FOUND')

      const latestVersion = await getLatestVersionForAgreement(
        mutationCtx.db,
        agreement._id,
      )
      invariant(latestVersion, 'NO_VERSION_TO_REVIEW')

      // Get active policies for review
      const policies = await listActivePolicyRules(mutationCtx.db)
      if (policies.length === 0) {
        throw new Error('No active policy rules found. Cannot review draft.')
      }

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
    },
  })

// Task with activities for initialization
export const runReviewTask = Builder.task(runReviewWorkItem).withActivities({
  onEnabled: async ({ workItem, mutationCtx, parent }) => {
    // Get agreement from parent workflow
    const agreement = await getAgreementByWorkflowId(
      mutationCtx.db,
      parent.workflow.id,
    )
    invariant(agreement, 'AGREEMENT_NOT_FOUND')

    // Get latest version (uploaded by previous task)
    const latestVersion = await getLatestVersionForAgreement(
      mutationCtx.db,
      agreement._id,
    )
    invariant(latestVersion, 'NO_VERSION_UPLOADED')

    // Initialize work item
    const workItemId = await workItem.initialize()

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
    // Work item's onInitialized will auto-start
    // Work item's onStarted will schedule LLM review
  },
})
