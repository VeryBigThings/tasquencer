import { Builder } from '../../../tasquencer'
import { authService } from '../../../authorization'
import { z } from 'zod'
import { startAndClaimWorkItem } from './helpers'
import { initializeContractsWorkItemAuth } from './helpersAuth'
import { getAgreementByWorkflowId, listActivePolicyRules } from '../db'
import invariant from 'tiny-invariant'

// Authorization policy for policy setup
const adminWritePolicy = authService.policies.requireScope('contracts:admin:write')

// Work item actions
const setupPoliciesActions = authService.builders.workItemActions
  .start(z.never(), adminWritePolicy, async ({ mutationCtx, workItem }) => {
    await startAndClaimWorkItem(mutationCtx, workItem)
  })
  .complete(
    z.object({
      policiesUploaded: z.number(),
      examplesUploaded: z.number(),
    }),
    adminWritePolicy,
    async ({ mutationCtx, workItem }) => {
      // Verify at least one policy rule exists
      const activePolicies = await listActivePolicyRules(mutationCtx.db)
      if (activePolicies.length < 1) {
        throw new Error('At least one policy rule is required before proceeding')
      }

      await workItem.complete()
    },
  )

// Create the work item
export const setupPoliciesWorkItem = Builder.workItem('setupPolicies').withActions(
  setupPoliciesActions.build(),
)

// Create the task with initialization
export const setupPoliciesTask = Builder.task(setupPoliciesWorkItem).withActivities({
  onEnabled: async ({ workItem, mutationCtx, parent }) => {
    // Get agreement from parent workflow
    const agreement = await getAgreementByWorkflowId(
      mutationCtx.db,
      parent.workflow.id,
    )
    invariant(agreement, 'AGREEMENT_NOT_FOUND')

    // Initialize work item
    const workItemId = await workItem.initialize()

    // Initialize work item metadata with authorization
    await initializeContractsWorkItemAuth(mutationCtx, workItemId, {
      scope: 'contracts:admin:write',
      agreementId: agreement._id,
      payload: {
        type: 'setupPolicies',
        taskName: 'Setup Policy Rules',
        priority: 'urgent',
      },
    })
  },
})
