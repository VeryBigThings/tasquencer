import { contractAgreementVersionManager } from '../definition'

/**
 * Export type-safe workflow APIs from the version manager
 *
 * REASONING:
 * - Version manager provides all workflow control operations (initialize, cancel, work item lifecycle)
 * - Exports both external APIs (user-callable) and internal APIs (for actions/scheduled functions)
 * - External APIs have isInternalMutation=false (require user auth)
 * - Internal APIs have isInternalMutation=true (bypass user auth, for system callbacks)
 * - Helpers provide workflow state queries (for UI display only, not business logic)
 *
 * USAGE:
 * - UI/User actions call external APIs (initializeRootWorkflow, startWorkItem, etc.)
 * - LLM action callbacks call internal APIs (internalCompleteWorkItem, internalFailWorkItem)
 * - Queries use helpers.getWorkflowTaskStates for UI progress indicators
 */
export const {
  // External APIs (user-callable, isInternalMutation=false)
  initializeRootWorkflow,
  cancelRootWorkflow,
  initializeWorkflow,
  cancelWorkflow,
  initializeWorkItem,
  startWorkItem,
  completeWorkItem,
  failWorkItem,
  cancelWorkItem,

  // Internal APIs (system callbacks, isInternalMutation=true)
  internalInitializeRootWorkflow,
  internalCancelRootWorkflow,
  internalInitializeWorkflow,
  internalCancelWorkflow,
  internalInitializeWorkItem,
  internalStartWorkItem,
  internalCompleteWorkItem,
  internalFailWorkItem,
  internalCancelWorkItem,

  // Helpers for reading workflow state (UI queries only)
  helpers: {
    getWorkflowTaskStates,
    getWorkflowState,
    getWorkItemState,
  },
} = contractAgreementVersionManager.apiForVersion('v1')

/**
 * Auto-complete setup policies task when policies already exist
 * Runs as scheduled mutation after work item is initialized
 */
import { internalMutation } from '../../../_generated/server'
import { internal } from '../../../_generated/api'
import { v } from 'convex/values'

export const autoCompleteSetupPolicies = internalMutation({
  args: {
    workItemId: v.id('tasquencerWorkItems'),
    policiesCount: v.number(),
  },
  handler: async (ctx, { workItemId, policiesCount }) => {
    console.log('[autoCompleteSetupPolicies] Auto-completing work item:', workItemId)

    // Start the work item (transitions state to 'started')
    await ctx.runMutation(internal.workflows.contracts.api.workflow.internalStartWorkItem, {
      workItemId,
      args: { name: 'setupPolicies' },
    })

    // Complete the work item
    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalCompleteWorkItem,
      {
        workItemId,
        args: {
          name: 'setupPolicies',
          payload: {
            policiesUploaded: policiesCount,
            examplesUploaded: 0,
          },
        },
      },
    )

    console.log('[autoCompleteSetupPolicies] Work item auto-completed, workflow proceeding to generation')
  },
})

/**
 * Internal version for agent to complete setup policies
 */
export const internalCompleteSetupPolicies = internalMutation({
  args: {
    workItemId: v.id('tasquencerWorkItems'),
  },
  handler: async (ctx, { workItemId }) => {
    console.log('[internalCompleteSetupPolicies] Completing work item:', workItemId)

    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalCompleteWorkItem,
      {
        workItemId,
        args: {
          name: 'setupPolicies',
          payload: {
            policiesUploaded: 1,
            examplesUploaded: 0,
          },
        },
      },
    )

    return { success: true }
  },
})

/**
 * Internal version for agent to upload client draft
 * SECURITY: Logs userId for audit trail
 */
export const internalUploadClientDraft = internalMutation({
  args: {
    workItemId: v.id('tasquencerWorkItems'),
    clientDraftText: v.string(),
    onBehalfOfUserId: v.optional(v.string()),
  },
  handler: async (ctx, { workItemId, clientDraftText, onBehalfOfUserId }) => {
    console.log('[internalUploadClientDraft] Uploading draft, length:', clientDraftText.length)
    console.log('[internalUploadClientDraft] On behalf of user:', onBehalfOfUserId || 'system')

    await ctx.runMutation(
      internal.workflows.contracts.api.workflow.internalCompleteWorkItem,
      {
        workItemId,
        args: {
          name: 'uploadClientDraft',
          payload: {
            clientDraftStorageId: 'text-only' as any,
            clientDraftText,
          },
        },
      },
    )

    return { success: true }
  },
})
