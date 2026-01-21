/**
 * Workflow Protocol
 *
 * Minimal protocol for AI-guided workflow execution.
 * Focuses on actions the user can take.
 *
 * @version 0.1.0
 */

import type { ProtocolContext } from './context.js';

/**
 * Describes an action's argument schema
 */
export interface ActionArgument {
  /** Argument name */
  name: string;

  /** Argument type (string, number, boolean, object, array) */
  type: string;

  /** Human-readable description of what this argument is for */
  description: string;

  /** Whether this argument is required */
  required: boolean;

  /** For object/array types, nested schema */
  schema?: ActionArgument[];

  /** Example value */
  example?: any;
}

/**
 * Describes an available workflow action
 */
export interface WorkflowAction {
  /** Unique action identifier (e.g., "uploadClientDraft") */
  actionName: string;

  /** Human-readable description of what this action does */
  actionDescription: string;

  /** Arguments this action accepts */
  actionArgs: ActionArgument[];

  /** Whether this action is currently executable by the user */
  executable: boolean;

  /** If not executable, why not (permission, state, etc.) */
  blockedReason?: string;
}

/**
 * Result of executing an action
 */
export interface ActionExecutionResult {
  /** Whether the action executed successfully */
  success: boolean;

  /** Error message if unsuccessful */
  error?: string;

  /** Optional data returned by the action */
  data?: Record<string, any>;
}

/**
 * Record of an executed action
 */
export interface ActionHistoryEntry {
  /** Unique identifier for this history entry */
  id: string;

  /** Action that was executed */
  actionName: string;

  /** Arguments provided to the action */
  actionArgs: Record<string, any>;

  /** User who performed the action */
  performedBy: string;

  /** When the action was executed */
  performedAt: Date;

  /** Optional comment/note about the action */
  comment?: string;

  /** Whether the action succeeded */
  success: boolean;

  /** Additional metadata captured during execution */
  metadata?: Record<string, any>;
}

/**
 * Workflow Protocol Interface
 *
 * Minimal interface for AI agents to guide users through workflows.
 * All data access (entities, states, etc.) is handled by IDataAccessProtocol.
 */
export interface IWorkflowProtocol {
  /**
   * Get available actions for an entity
   *
   * @param entityId - Entity identifier (e.g., agreement ID)
   * @param executableOnly - If true, only return actions the user can currently execute
   * @param context - Protocol context
   * @returns Array of available actions with their metadata
   *
   * @example
   * const actions = await getActions("agreement_123", false, context)
   * // [
   * //   { actionName: "uploadClientDraft", executable: true, ... },
   * //   { actionName: "applyProposals", executable: false, blockedReason: "Draft not uploaded yet" }
   * // ]
   */
  getActions(
    entityId: string,
    executableOnly: boolean,
    context: ProtocolContext
  ): Promise<WorkflowAction[]>;

  /**
   * Execute a workflow action
   *
   * @param entityId - Entity identifier
   * @param actionName - Name of the action to execute
   * @param actionArgs - Arguments for the action
   * @param context - Protocol context
   * @returns Execution result
   *
   * @example
   * await executeAction("agreement_123", "uploadClientDraft", {
   *   clientDraftText: "...",
   *   notes: "Client requested changes to payment terms"
   * }, context)
   */
  executeAction(
    entityId: string,
    actionName: string,
    actionArgs: Record<string, any>,
    context: ProtocolContext
  ): Promise<ActionExecutionResult>;

  /**
   * Get action execution history for an entity
   *
   * @param entityId - Entity identifier
   * @param limit - Maximum number of entries to return (default: 50)
   * @param offset - Number of entries to skip (default: 0)
   * @param context - Protocol context
   * @returns Array of history entries, most recent first
   *
   * @example
   * const history = await getActionsHistory("agreement_123", 50, 0, context)
   * // [
   * //   { actionName: "uploadClientDraft", performedBy: "user@example.com", performedAt: ..., success: true },
   * //   { actionName: "setupPolicies", performedBy: "admin@example.com", performedAt: ..., success: true }
   * // ]
   */
  getActionsHistory(
    entityId: string,
    limit?: number,
    offset?: number,
    context?: ProtocolContext
  ): Promise<ActionHistoryEntry[]>;
}
