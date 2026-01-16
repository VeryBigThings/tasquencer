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
