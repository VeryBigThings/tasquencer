import { Builder } from '../../../tasquencer'
import { z } from 'zod'
import { initializeContractsWorkItemAuth } from './helpersAuth'
import { getAgreementByWorkflowId, listActivePolicyRules } from '../db'
import invariant from 'tiny-invariant'
import { internal } from '../../../_generated/api'

// Work item actions
const setupPoliciesActions = Builder.workItemActions()
  .start(z.never(), async ({ workItem }) => {
    // Just start - don't claim (claiming happens separately in UI or auto-completion)
    await workItem.start()
  })
  .complete(
    z.object({
      policiesUploaded: z.number(),
      examplesUploaded: z.number(),
    }),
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
  setupPoliciesActions,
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

    // Check if policies already exist
    const existingPolicies = await listActivePolicyRules(mutationCtx.db)

    // Check if policies already exist
    if (existingPolicies.length > 0) {
      // Policies exist - create work item but immediately schedule auto-completion
      console.log('[setupPolicies] Policies already exist (', existingPolicies.length, '), will auto-complete')

      const workItemId = await workItem.initialize()

      // Schedule immediate auto-completion (runs after this mutation completes)
      await mutationCtx.scheduler.runAfter(
        0,
        (internal as any).workflows.contracts.api.workflow.autoCompleteSetupPolicies,
        {
          workItemId,
          policiesCount: existingPolicies.length,
        },
      )

      console.log('[setupPolicies] Auto-completion scheduled')
      return
    }

    // No policies - create work item for user to upload them
    console.log('[setupPolicies] No policies found, creating manual task')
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
