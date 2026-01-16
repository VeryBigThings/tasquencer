import { Builder } from '../../../tasquencer'
import { internal } from '../../../_generated/api'
import { z } from 'zod'
import {
  getAgreementByWorkflowId,
  listActivePolicyRules,
  listActiveExampleAgreements,
  updateAgreementStatus,
} from '../db'
import invariant from 'tiny-invariant'

// Work item with actions for auto-trigger pattern
const generateAgreementActions = Builder.workItemActions()
  .start(z.never(), async ({ workItem }) => {
    await workItem.start()
  })
  .complete(z.never(), async ({ workItem }) => {
    await workItem.complete()
  })

export const generateAgreementWorkItem = Builder.workItem('generateAgreement')
  .withActions(generateAgreementActions)
  .withActivities({
    onInitialized: async ({ workItem }) => {
      // Auto-start when initialized
      workItem.start({})
    },

    onStarted: async ({ workItem, mutationCtx, parent, registerScheduled }) => {
      // In work item activities, workItem.id IS available
      const workItemId = workItem.id

      // Get agreement and context
      const agreement = await getAgreementByWorkflowId(
        mutationCtx.db,
        parent.workflow.id,
      )
      invariant(agreement, 'AGREEMENT_NOT_FOUND')

      // Fetch active policies and examples
      const policies = await listActivePolicyRules(mutationCtx.db)
      const examples = await listActiveExampleAgreements(mutationCtx.db)

      if (policies.length === 0) {
        throw new Error('No active policy rules found. Cannot generate agreement.')
      }

      // Schedule LLM generation action
      await registerScheduled(
        mutationCtx.scheduler.runAfter(
          0,
          internal.workflows.contracts.actions.generateAgreementContent,
          {
            agreementId: agreement._id,
            workItemId,
            agreementType: agreement.agreementType,
            clientName: agreement.clientName,
            title: agreement.title,
            policyTexts: policies.map((p) => p.extractedText),
            exampleTexts: examples.map((e) => e.extractedText),
          },
        ),
      )
    },
  })

// Task with activities for initialization
export const generateAgreementTask = Builder.task(generateAgreementWorkItem).withActivities({
  onEnabled: async ({ workItem, mutationCtx, parent }) => {
    // Get agreement from parent workflow
    const agreement = await getAgreementByWorkflowId(
      mutationCtx.db,
      parent.workflow.id,
    )
    invariant(agreement, 'AGREEMENT_NOT_FOUND')

    // Update agreement status to generating
    await updateAgreementStatus(mutationCtx.db, agreement._id, 'generating')

    // Initialize work item (no payload needed)
    await workItem.initialize()
    // Work item's onInitialized will auto-start
    // Work item's onStarted will schedule LLM action
  },
})
