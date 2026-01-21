/**
 * Contracts Track
 *
 * Unified trackframe protocol implementation for the contracts workflow.
 * Composes workflow, data access, and document retrieval protocols.
 *
 * Usage:
 * ```typescript
 * const client = new ConvexHttpClient(CONVEX_URL)
 * const track = new ContractsTrack(client)
 *
 * // Discover available actions
 * const actions = await track.workflows.getActions(agreementId, true, context)
 *
 * // Query data
 * const agreements = await track.data.query('agreements', criteria, context)
 *
 * // Execute action
 * await track.workflows.executeAction(agreementId, 'complete_setupPolicies', args, context)
 * ```
 */

import type { ITrackFrameProtocol } from '@repo/trackframe'
import type { ConvexHttpClient } from 'convex/browser'
import { WorkflowProtocolAdapter } from './WorkflowProtocolAdapter'
import { DataAccessProtocolAdapter } from './DataAccessProtocolAdapter'
import { DocumentRetrievalProtocolAdapter } from './DocumentRetrievalProtocolAdapter'

/**
 * Contracts Track
 *
 * Main entry point for trackframe protocol access to contracts workflow.
 * Implements ITrackFrameProtocol by composing three sub-protocols.
 */
export class ContractsTrack implements ITrackFrameProtocol {
  /**
   * Workflow action orchestration
   *
   * Methods:
   * - getActions(entityId, executableOnly, context)
   * - executeAction(entityId, actionName, actionArgs, context)
   * - getActionsHistory(entityId, limit, offset, context)
   */
  public workflows: WorkflowProtocolAdapter

  /**
   * Data access (CRUD operations)
   *
   * Methods:
   * - getModels(context)
   * - getById(modelName, id, context)
   * - query(modelName, criteria, context)
   * - create(modelName, data, context)
   * - update(modelName, filters, data, context)
   * - delete(modelName, filters, context)
   */
  public data: DataAccessProtocolAdapter

  /**
   * Document retrieval and semantic search (stub)
   *
   * All methods throw "not implemented" errors.
   * Future: RAG integration for policy/example search.
   */
  public documents: DocumentRetrievalProtocolAdapter

  /**
   * Create a new Contracts Track
   *
   * @param convexClient - Authenticated Convex HTTP client
   */
  constructor(convexClient: ConvexHttpClient) {
    this.workflows = new WorkflowProtocolAdapter(convexClient)
    this.data = new DataAccessProtocolAdapter(convexClient)
    this.documents = new DocumentRetrievalProtocolAdapter()
  }
}
