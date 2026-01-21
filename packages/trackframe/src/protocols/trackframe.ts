/**
 * Trackframe Protocol
 *
 * Unified protocol interface aggregating all track capabilities:
 * workflow actions, data access, and document retrieval.
 *
 * @version 0.1.0
 */

import type { IWorkflowProtocol } from './workflow.js';
import type { IDataAccessProtocol } from './data-access.js';
import type { IDocumentRetrievalProtocol } from './document-retrieval.js';

/**
 * Unified Trackframe Protocol
 *
 * Aggregates all track capabilities into a single interface.
 * Uses composition to maintain separation of concerns.
 *
 * Each sub-protocol can be implemented and tested independently,
 * then composed into a single track interface.
 */
export interface ITrackFrameProtocol {
  /**
   * Workflow action orchestration
   *
   * Provides methods for discovering and executing workflow actions.
   * See WORKFLOW_PROTOCOL.md for details.
   *
   * Methods:
   * - getActions(entityId, executableOnly, context)
   * - executeAction(entityId, actionName, actionArgs, context)
   * - getActionsHistory(entityId, limit, offset, context)
   */
  workflows: IWorkflowProtocol;

  /**
   * Data access (CRUD operations)
   *
   * Provides methods for querying and manipulating data models.
   * See DATA_ACCESS_PROTOCOL.md for details.
   *
   * Methods:
   * - getModels(context)
   * - getById(modelName, id, context)
   * - query(modelName, criteria, context)
   * - create(modelName, data, context)
   * - update(modelName, filters, data, context)
   * - delete(modelName, filters, context)
   */
  data: IDataAccessProtocol;

  /**
   * Document retrieval and semantic search
   *
   * Provides methods for indexing and searching documents.
   * See DOCUMENT_RETRIEVAL_PROTOCOL.md for details.
   *
   * Methods:
   * - indexDocument(document, context)
   * - semanticSearch(query, context)
   * - findSimilar(query, context)
   * - getDocumentById(id, context)
   * - deleteDocument(id, context)
   * - getDocumentCount(namespace, filters, context)
   */
  documents: IDocumentRetrievalProtocol;
}
