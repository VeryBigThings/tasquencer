/**
 * Document Retrieval Protocol
 *
 * Minimal protocol for semantic search and document retrieval using vector embeddings.
 * Aligned with Convex RAG component capabilities.
 *
 * @version 0.1.0
 */

import type { ProtocolContext } from './context.js';

/**
 * Filter value for metadata filtering
 */
export interface FilterValue {
  /** Filter name (e.g., "type", "status", "author") */
  name: string;

  /** Filter value (e.g., "contract", "draft", "john@example.com") */
  value: string;
}

/**
 * Document to be indexed
 */
export interface DocumentInput {
  /**
   * Namespace for organizing documents
   * Use entity ID, user ID, or any contextual identifier
   * Examples: "agreement_123", "user_456", "global"
   */
  namespace: string;

  /** Document title */
  title: string;

  /** Document content (will be chunked and embedded automatically) */
  content: string;

  /**
   * Metadata as name/value pairs for filtering
   * Filter values with the same name are OR'd together
   */
  filterValues?: FilterValue[];

  /**
   * Importance weight (0-1)
   * Higher values boost this document in search results
   * Default: 1.0
   */
  importance?: number;
}

/**
 * Semantic search query
 */
export interface SearchQuery {
  /** Namespace to search in */
  namespace: string;

  /** Natural language search query */
  query: string;

  /** Maximum number of results (default: 10) */
  limit?: number;

  /**
   * Minimum relevance score (0-1)
   * Higher scores = more relevant
   * Default: 0 (no filtering)
   */
  minScore?: number;

  /**
   * Filters to apply
   * Multiple filters with same name are OR'd
   * Different filter names are AND'd
   */
  filters?: FilterValue[];

  /**
   * Include surrounding chunks for context
   * before: Number of chunks before the match
   * after: Number of chunks after the match
   */
  chunkContext?: {
    before: number;
    after: number;
  };
}

/**
 * Similarity search query
 */
export interface SimilarityQuery {
  /** Document ID to find similar documents to */
  documentId: string;

  /** Namespace to search in */
  namespace: string;

  /** Maximum number of results (default: 10) */
  limit?: number;

  /** Minimum similarity score (0-1) */
  minScore?: number;

  /** Filters to apply */
  filters?: FilterValue[];
}

/**
 * Document with metadata
 */
export interface Document {
  /** Document ID */
  id: string;

  /** Namespace */
  namespace: string;

  /** Document title */
  title: string;

  /** Document content */
  content: string;

  /** Filter values (metadata) */
  filterValues: FilterValue[];

  /** Importance weight */
  importance: number;

  /** Created timestamp */
  createdAt: Date;

  /** Last updated timestamp */
  updatedAt: Date;
}

/**
 * Single search result
 */
export interface SearchResult {
  /** Document ID */
  documentId: string;

  /** Matched chunk content */
  content: string;

  /** Relevance score (0-1, higher = more relevant) */
  score: number;

  /** Chunk order in original document */
  order: number;
}

/**
 * Search results
 */
export interface SearchResponse {
  /** Matched documents/chunks */
  results: SearchResult[];

  /**
   * Formatted text with all results
   * Chunks separated by "..."
   * Documents separated by "---"
   */
  text: string;

  /** Total number of results */
  total: number;

  /** Processing time in milliseconds */
  processingTime: number;
}

/**
 * Result of indexing operation
 */
export interface IndexingResult {
  /** Whether indexing was successful */
  success: boolean;

  /** Document ID */
  documentId: string;

  /** Number of chunks created */
  chunkCount: number;

  /** Processing time in milliseconds */
  processingTime: number;

  /** Error message if unsuccessful */
  error?: string;
}

/**
 * Document Retrieval Protocol Interface
 *
 * Provides semantic search and document management capabilities.
 * Aligned with Convex RAG component.
 */
export interface IDocumentRetrievalProtocol {
  /**
   * Index a document for semantic search, reindex if document already exists
   *
   * Documents are automatically chunked and embedded.
   * Uses namespaces to organize documents by entity, user, or context.
   *
   * @param document - Document to index
   * @param context - Authorization context
   * @returns Indexing result
   */
  indexDocument(
    document: DocumentInput,
    context: ProtocolContext
  ): Promise<IndexingResult>;

  /**
   * Perform semantic search across documents
   *
   * Finds documents by semantic meaning using vector similarity.
   * Results are ordered by relevance score.
   *
   * @param query - Search query
   * @param context - Authorization context
   * @returns Search results with relevance scores
   */
  semanticSearch(
    query: SearchQuery,
    context: ProtocolContext
  ): Promise<SearchResponse>;

  /**
   * Find documents similar to a given document
   *
   * Uses the document's embedding to find semantically similar documents.
   *
   * @param query - Similarity query
   * @param context - Authorization context
   * @returns Similar documents with scores
   */
  findSimilar(
    query: SimilarityQuery,
    context: ProtocolContext
  ): Promise<SearchResponse>;

  /**
   * Get a document by ID
   *
   * @param id - Document identifier
   * @param context - Authorization context
   * @returns The document or null if not found
   */
  getDocumentById(
    id: string,
    context: ProtocolContext
  ): Promise<Document | null>;

  /**
   * Delete a document
   *
   * Removes the document and its embeddings from the index.
   *
   * @param id - Document identifier
   * @param context - Authorization context
   * @returns Whether deletion was successful
   */
  deleteDocument(
    id: string,
    context: ProtocolContext
  ): Promise<boolean>;

  /**
   * Get document count
   *
   * Count documents in a namespace, optionally filtered.
   *
   * @param namespace - Namespace to count in
   * @param filters - Optional filters
   * @param context - Authorization context
   * @returns Number of documents
   */
  getDocumentCount(
    namespace: string,
    filters: FilterValue[] | undefined,
    context: ProtocolContext
  ): Promise<number>;
}
