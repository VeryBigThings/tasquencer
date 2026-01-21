/**
 * Trackframe Protocols
 *
 * Unified protocol interfaces for track capabilities.
 */

// Context
export type { ProtocolContext } from './context.js';

// Workflow Protocol
export type {
  ActionArgument,
  WorkflowAction,
  ActionExecutionResult,
  ActionHistoryEntry,
  IWorkflowProtocol,
} from './workflow.js';

// Data Access Protocol
export type {
  FilterOperator,
  FieldFilter,
  FilterGroup,
  QueryCriteria,
  QueryResult,
  ModelField,
  Model,
  GetModelsResult,
  GetByIdResult,
  CreateResult,
  UpdateResult,
  DeleteResult,
  IDataAccessProtocol,
} from './data-access.js';

// Document Retrieval Protocol
export type {
  FilterValue,
  DocumentInput,
  SearchQuery,
  SimilarityQuery,
  Document,
  SearchResult,
  SearchResponse,
  IndexingResult,
  IDocumentRetrievalProtocol,
} from './document-retrieval.js';

// Trackframe Protocol (Composition)
export type { ITrackFrameProtocol } from './trackframe.js';
