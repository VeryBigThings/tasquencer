/**
 * Data Access Protocol
 *
 * Minimal CRUD protocol for AI-guided data access.
 * Aligned with Convex database capabilities.
 *
 * @version 0.1.0
 */

import type { ProtocolContext } from './context.js';

/**
 * Field filter operators
 */
export type FilterOperator =
  | 'eq'         // Equals
  | 'ne'         // Not equals
  | 'gt'         // Greater than
  | 'gte'        // Greater than or equal
  | 'lt'         // Less than
  | 'lte'        // Less than or equal
  | 'in'         // In array
  | 'contains'   // String contains
  | 'startsWith' // String starts with
  | 'exists';    // Field exists

/**
 * Single field filter
 */
export interface FieldFilter {
  /** Field name (supports dot notation for nested fields) */
  field: string;

  /** Filter operator */
  operator: FilterOperator;

  /** Value to compare against */
  value: any;
}

/**
 * Group of filters with logical operator
 */
export interface FilterGroup {
  /**
   * Logical operator combining filters
   * 'and' - all filters must match
   * 'or' - any filter must match
   */
  operator: 'and' | 'or';

  /**
   * Filters in this group
   */
  filters: FieldFilter[];
}

/**
 * Query criteria with filters, sorting, and pagination
 */
export interface QueryCriteria {
  /**
   * Filters to apply
   */
  filters?: FilterGroup;

  /**
   * Index to use for performance (Convex-specific)
   * Format: "by_fieldName" (e.g., "by_status")
   * First filter should match the index field for optimal performance
   */
  index?: string;

  /**
   * Sort order
   * Note: Convex can only order by _creationTime or indexed field
   */
  order?: {
    field: string;
    direction: 'asc' | 'desc';
  };

  /**
   * Pagination
   */
  limit?: number;
  cursor?: string; // Convex pagination cursor
}

/**
 * Query result with pagination
 */
export interface QueryResult<T = any> {
  /** Result documents */
  items: T[];

  /** Whether there are more results */
  hasMore: boolean;

  /** Cursor for next page */
  nextCursor?: string;

  /** Total count (if available/computed) */
  totalCount?: number;
}

/**
 * Model field definition
 */
export interface ModelField {
  /** Field name */
  name: string;

  /** Field type (string, number, boolean, id, array, object, etc.) */
  type: string;

  /** Whether this field is required */
  required: boolean;

  /** Human-readable description */
  description?: string;

  /** For array/object types, nested schema */
  schema?: ModelField[];

  /** Example value */
  example?: any;
}

/**
 * Model definition
 */
export interface Model {
  /** Model name (e.g., 'agreements', 'proposals') */
  name: string;

  /** Human-readable description of what this model represents */
  description?: string;

  /** Fields in this model */
  fields: ModelField[];

  /** Available indexes for query optimization (Convex-specific) */
  indexes?: string[];
}

/**
 * Result of getModels
 */
export interface GetModelsResult {
  models: Model[];
}

/**
 * Result of getById operation
 */
export interface GetByIdResult<T = any> {
  /** Document data (null if not found) */
  data: T | null;
}

/**
 * Result of create operation
 */
export interface CreateResult<T = any> {
  /** ID of created document */
  id: string;

  /** Created document */
  data: T;
}

/**
 * Result of update operation
 */
export interface UpdateResult {
  /** Number of documents updated */
  count: number;

  /** IDs of updated documents */
  ids: string[];
}

/**
 * Result of delete operation
 */
export interface DeleteResult {
  /** Number of documents deleted */
  count: number;

  /** IDs of deleted documents */
  ids: string[];
}

/**
 * Cross-track reference
 *
 * Represents a typed relationship between entities across different tracks.
 * Used for linking related entities in different workflow contexts.
 */
export interface CrossTrackReference {
  /** Unique reference ID */
  id: string;

  /** Relationship type/label (e.g., "depends-on", "related-to", "supersedes") */
  relationshipType: string;

  /** Source entity ID */
  sourceEntityId: string;

  /** Source model/table name */
  sourceModelName: string;

  /** Target entity ID */
  targetEntityId: string;

  /** Target model/table name */
  targetModelName: string;

  /** Optional metadata about the relationship */
  metadata?: Record<string, any>;

  /** When the reference was created (Unix timestamp in milliseconds) */
  createdAt: number;
}

/**
 * Direction filter for cross-track reference queries
 */
export type ReferenceDirection = 'outgoing' | 'incoming' | 'both';

/**
 * Data Access Protocol Interface
 *
 * Provides standardized CRUD operations and querying.
 */
export interface IDataAccessProtocol {
  /**
   * Get all available models with their schemas
   *
   * Returns models the user has access to based on authorization context.
   * This allows AI agents to discover what data is available and how to query it.
   *
   * @param context - Authorization context
   * @returns List of models with their field schemas
   */
  getModels(context: ProtocolContext): Promise<GetModelsResult>;

  /**
   * Get a single document by ID
   *
   * @param modelName - Model/table name
   * @param id - Document ID
   * @param context - Authorization context
   * @returns Document or null if not found
   */
  getById(
    modelName: string,
    id: string,
    context: ProtocolContext
  ): Promise<GetByIdResult>;

  /**
   * Query documents with filters, sorting, and pagination
   *
   * @param modelName - Model/table name
   * @param criteria - Query criteria
   * @param context - Authorization context
   * @returns Query results with pagination
   */
  query(
    modelName: string,
    criteria: QueryCriteria,
    context: ProtocolContext
  ): Promise<QueryResult>;

  /**
   * Create a new document
   *
   * @param modelName - Model/table name
   * @param data - Document data
   * @param context - Authorization context
   * @returns Created document with ID
   */
  create(
    modelName: string,
    data: Record<string, any>,
    context: ProtocolContext
  ): Promise<CreateResult>;

  /**
   * Update documents matching filters
   *
   * @param modelName - Model/table name
   * @param filters - Filters to match documents to update
   * @param data - Partial data to update
   * @param context - Authorization context
   * @returns Update result with count and IDs
   */
  update(
    modelName: string,
    filters: FilterGroup,
    data: Record<string, any>,
    context: ProtocolContext
  ): Promise<UpdateResult>;

  /**
   * Delete documents matching filters
   *
   * @param modelName - Model/table name
   * @param filters - Filters to match documents to delete
   * @param context - Authorization context
   * @returns Delete result with count and IDs
   */
  delete(
    modelName: string,
    filters: FilterGroup,
    context: ProtocolContext
  ): Promise<DeleteResult>;

  /**
   * Get cross-track references for an entity
   *
   * Returns references where the entity is source (outgoing), target (incoming), or both.
   * Multiple references with the same source->target but different relationshipTypes are allowed.
   *
   * @param entityId - Entity ID to get references for
   * @param entityModelName - Model name of the entity
   * @param direction - Filter by reference direction (default: 'both')
   * @param context - Authorization context
   * @returns Array of cross-track references
   */
  getCrossTrackReferences(
    entityId: string,
    entityModelName: string,
    direction: ReferenceDirection,
    context: ProtocolContext
  ): Promise<CrossTrackReference[]>;

  /**
   * Create a cross-track reference
   *
   * Links two entities across tracks with a typed relationship.
   * The id and createdAt are set automatically server-side.
   *
   * Note: Multiple references with the same source/target but different
   * relationshipTypes are allowed (e.g., entity A can both "depends-on"
   * and "relates-to" entity B).
   *
   * @param reference - Reference data (without id and createdAt)
   * @param context - Authorization context
   * @returns The created reference with id and createdAt
   */
  createCrossTrackReference(
    reference: Omit<CrossTrackReference, 'id' | 'createdAt'>,
    context: ProtocolContext
  ): Promise<CrossTrackReference>;

  /**
   * Delete a cross-track reference by ID
   *
   * @param referenceId - Reference ID to delete
   * @param context - Authorization context
   * @returns true if deleted, false if not found
   */
  deleteCrossTrackReference(
    referenceId: string,
    context: ProtocolContext
  ): Promise<boolean>;
}
