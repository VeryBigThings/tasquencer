/**
 * Workflow Protocol Adapter
 *
 * Implements IWorkflowProtocol for contracts workflow.
 * Maps work items to executable actions for AI-guided workflows.
 *
 * Architecture:
 * - Action Discovery: Query work items and map to available actions based on state
 * - Action Naming: `<verb>_<workItemType>` (e.g., "claim_setupPolicies", "complete_uploadClientDraft")
 * - Action Execution: Parse action name → find work item → call appropriate API
 * - Authorization: Check user scopes against work item metadata
 */

import type {
  IWorkflowProtocol,
  ProtocolContext,
  WorkflowAction,
  ActionArgument,
  ActionExecutionResult,
  ActionHistoryEntry,
} from '@repo/trackframe'
import type { ConvexHttpClient } from 'convex/browser'
import { api } from '../../../_generated/api'
import type { Id } from '../../../_generated/dataModel'

/**
 * Work item action argument schemas by type
 *
 * Each work item type has specific arguments for completion.
 */
const ACTION_ARG_SCHEMAS: Record<string, ActionArgument[]> = {
  setupPolicies: [
    {
      name: 'policiesUploaded',
      type: 'number',
      description: 'Number of policy rules uploaded',
      required: true,
      example: 2,
    },
    {
      name: 'examplesUploaded',
      type: 'number',
      description: 'Number of example agreements uploaded',
      required: true,
      example: 1,
    },
  ],
  generateAgreement: [],
  uploadClientDraft: [
    {
      name: 'clientDraftText',
      type: 'string',
      description: 'Full text of the client draft agreement',
      required: true,
    },
  ],
  runReview: [],
  applyProposals: [
    {
      name: 'decisions',
      type: 'array',
      description: 'Array of proposal decisions',
      required: true,
      schema: [
        {
          name: 'proposalId',
          type: 'string',
          description: 'Proposal ID',
          required: true,
        },
        {
          name: 'accept',
          type: 'boolean',
          description: 'True to accept, false to reject',
          required: true,
        },
      ],
    },
  ],
}

/**
 * Work item descriptions by type
 */
const ACTION_DESCRIPTIONS: Record<string, Record<string, string>> = {
  setupPolicies: {
    claim: 'Claim the policy setup task to begin uploading policy rules',
    complete: 'Complete policy setup after uploading policy rules and examples',
    cancel: 'Cancel the policy setup task',
  },
  generateAgreement: {
    claim: 'Claim the agreement generation task (typically auto-claimed by system)',
    complete: 'Complete agreement generation (handled by LLM agent)',
    cancel: 'Cancel agreement generation',
  },
  uploadClientDraft: {
    claim: 'Claim the task to upload client draft for review',
    complete: 'Upload the client draft text for LLM review',
    cancel: 'Cancel client draft upload',
  },
  runReview: {
    claim: 'Claim the review task (typically auto-claimed by system)',
    complete: 'Complete review task (handled by LLM agent)',
    cancel: 'Cancel review',
  },
  applyProposals: {
    claim: 'Claim the task to review and apply LLM proposals',
    complete: 'Apply decisions to all proposals (accept or reject each)',
    cancel: 'Cancel proposal application',
  },
}

/**
 * Helper: Check if user has any of the required scopes
 */
function hasAnyScope(context: ProtocolContext, requiredScopes: string[]): boolean {
  return requiredScopes.some((scope) => context.user.roles.includes(scope))
}

/**
 * Helper: Check if user can execute action based on scope
 */
function canExecuteAction(context: ProtocolContext, requiredScope: string): boolean {
  return context.user.roles.includes(requiredScope)
}

/**
 * Workflow Protocol Adapter
 *
 * Implements workflow action discovery and execution for contracts.
 */
export class WorkflowProtocolAdapter implements IWorkflowProtocol {
  constructor(private client: ConvexHttpClient) {}

  /**
   * Get available actions for an agreement
   *
   * Algorithm:
   * 1. Get agreement by entity ID
   * 2. Get workflow for agreement
   * 3. Query all work items for workflow
   * 4. For each work item:
   *    - Extract type from metadata payload
   *    - Map state to available actions (initialized → claim/cancel, started → complete/cancel)
   *    - Check authorization
   *    - Build WorkflowAction with args schema
   * 5. Filter by executableOnly if requested
   */
  async getActions(
    entityId: string,
    executableOnly: boolean,
    context: ProtocolContext,
  ): Promise<WorkflowAction[]> {
    // Get agreement
    const agreement = await this.client.query(
      api.workflows.contracts.db.getAgreementById as any,
      {
        agreementId: entityId as Id<'agreements'>,
      },
    )

    if (!agreement) {
      throw new Error(`Agreement '${entityId}' not found`)
    }

    // Get workflow state to find all work items
    const workflowState = await this.client.query(
      api.workflows.contracts.api.workflow.helpers.getWorkflowTaskStates as any,
      {
        workflowId: agreement.workflowId,
      },
    )

    if (!workflowState) {
      return []
    }

    const actions: WorkflowAction[] = []

    // Process each task/work item
    for (const task of workflowState.tasks) {
      // Get work item metadata for authorization and type info
      const metadata = await this.client.query(
        api.workflows.contracts.api.workItems.getWorkItemMetadata as any,
        {
          workItemId: task.workItemId,
        },
      )

      if (!metadata || !metadata.payload) {
        continue
      }

      const workItemType = metadata.payload.type
      const workItemState = task.state

      // Determine available actions based on state
      const availableVerbs: string[] = []

      if (workItemState === 'initialized') {
        // Can claim or cancel
        availableVerbs.push('claim', 'cancel')
      } else if (workItemState === 'started') {
        // Can complete or cancel
        availableVerbs.push('complete', 'cancel')
      } else {
        // Completed/failed/cancelled - no actions available
        continue
      }

      // Get required scope from metadata
      const requiredScope = (metadata as any).scope || 'contracts:staff'

      // Build actions for each verb
      for (const verb of availableVerbs) {
        const actionName = `${verb}_${workItemType}`
        const canExecute = canExecuteAction(context, requiredScope)

        const action: WorkflowAction = {
          actionName,
          actionDescription:
            ACTION_DESCRIPTIONS[workItemType]?.[verb] || `${verb} ${workItemType}`,
          actionArgs: verb === 'complete' ? ACTION_ARG_SCHEMAS[workItemType] || [] : [],
          executable: canExecute,
          blockedReason: canExecute
            ? undefined
            : `Requires scope: ${requiredScope}`,
        }

        actions.push(action)
      }
    }

    // Filter by executableOnly if requested
    if (executableOnly) {
      return actions.filter((a) => a.executable)
    }

    return actions
  }

  /**
   * Execute a workflow action
   *
   * Algorithm:
   * 1. Parse action name: "complete_uploadClientDraft" → verb="complete", type="uploadClientDraft"
   * 2. Get agreement and find matching work item
   * 3. Verify authorization
   * 4. Call appropriate API based on verb:
   *    - claim → startWorkItem
   *    - complete → completeWorkItem
   *    - cancel → cancelWorkItem
   */
  async executeAction(
    entityId: string,
    actionName: string,
    actionArgs: Record<string, any>,
    context: ProtocolContext,
  ): Promise<ActionExecutionResult> {
    try {
      // Parse action name
      const parts = actionName.split('_')
      if (parts.length < 2) {
        throw new Error(`Invalid action name format: ${actionName}`)
      }

      const verb = parts[0]
      const workItemType = parts.slice(1).join('_')

      // Get agreement
      const agreement = await this.client.query(
        api.workflows.contracts.db.getAgreementById as any,
        {
          agreementId: entityId as Id<'agreements'>,
        },
      )

      if (!agreement) {
        throw new Error(`Agreement '${entityId}' not found`)
      }

      // Find matching work item
      const workflowState = await this.client.query(
        api.workflows.contracts.api.workflow.helpers.getWorkflowTaskStates as any,
        {
          workflowId: agreement.workflowId,
        },
      )

      if (!workflowState) {
        throw new Error('Workflow not found')
      }

      let targetWorkItemId: string | null = null

      for (const task of workflowState.tasks) {
        const metadata = await this.client.query(
          api.workflows.contracts.api.workItems.getWorkItemMetadata as any,
          {
            workItemId: task.workItemId,
          },
        )

        if (metadata?.payload?.type === workItemType) {
          targetWorkItemId = task.workItemId
          break
        }
      }

      if (!targetWorkItemId) {
        throw new Error(`Work item of type '${workItemType}' not found`)
      }

      // Execute action based on verb
      switch (verb) {
        case 'claim': {
          // Start the work item (claim it)
          await this.client.mutation(
            api.workflows.contracts.api.workflow.startWorkItem as any,
            {
              workItemId: targetWorkItemId as Id<'tasquencerWorkItems'>,
              args: { name: workItemType },
            },
          )

          return { success: true, data: { workItemId: targetWorkItemId } }
        }

        case 'complete': {
          // Complete the work item with payload
          const payload = { ...actionArgs, name: workItemType }

          await this.client.mutation(
            api.workflows.contracts.api.workflow.completeWorkItem as any,
            {
              workItemId: targetWorkItemId as Id<'tasquencerWorkItems'>,
              args: { name: workItemType, payload: actionArgs },
            },
          )

          return { success: true, data: { workItemId: targetWorkItemId } }
        }

        case 'cancel': {
          // Cancel the work item
          await this.client.mutation(
            api.workflows.contracts.api.workflow.cancelWorkItem as any,
            {
              workItemId: targetWorkItemId as Id<'tasquencerWorkItems'>,
            },
          )

          return { success: true, data: { workItemId: targetWorkItemId } }
        }

        default:
          throw new Error(`Unknown verb: ${verb}`)
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Action execution failed',
      }
    }
  }

  /**
   * Get action execution history for an agreement
   *
   * Returns history of completed work items.
   * Uses work item metadata and completion timestamps.
   */
  async getActionsHistory(
    entityId: string,
    limit: number = 50,
    offset: number = 0,
    context?: ProtocolContext,
  ): Promise<ActionHistoryEntry[]> {
    // Get agreement
    const agreement = await this.client.query(
      api.workflows.contracts.db.getAgreementById as any,
      {
        agreementId: entityId as Id<'agreements'>,
      },
    )

    if (!agreement) {
      throw new Error(`Agreement '${entityId}' not found`)
    }

    // Get workflow state
    const workflowState = await this.client.query(
      api.workflows.contracts.api.workflow.helpers.getWorkflowTaskStates as any,
      {
        workflowId: agreement.workflowId,
      },
    )

    if (!workflowState) {
      return []
    }

    const history: ActionHistoryEntry[] = []

    // Process all work items (completed ones for history)
    for (const task of workflowState.tasks) {
      // Only include completed or failed work items in history
      if (task.state !== 'completed' && task.state !== 'failed') {
        continue
      }

      const metadata = await this.client.query(
        api.workflows.contracts.api.workItems.getWorkItemMetadata as any,
        {
          workItemId: task.workItemId,
        },
      )

      if (!metadata || !metadata.payload) {
        continue
      }

      const workItemType = metadata.payload.type
      const actionName = workItemType

      // Get performer
      const performedBy = metadata.claim?.userId || 'system'

      // Get timestamp (use claim time or creation time)
      const performedAt = metadata.claim?.at
        ? new Date(metadata.claim.at)
        : new Date(agreement.createdAt)

      history.push({
        id: task.workItemId,
        actionName,
        actionArgs: {}, // We don't track args in metadata
        performedBy,
        performedAt,
        success: task.state === 'completed',
        metadata: {
          taskName: metadata.taskName,
          priority: metadata.priority,
          state: task.state,
        },
      })
    }

    // Sort by performedAt descending (most recent first)
    history.sort((a, b) => b.performedAt.getTime() - a.performedAt.getTime())

    // Apply pagination
    return history.slice(offset, offset + limit)
  }
}
