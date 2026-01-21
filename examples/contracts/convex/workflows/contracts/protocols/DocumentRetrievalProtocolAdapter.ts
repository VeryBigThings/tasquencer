/**
 * Document Retrieval Protocol Adapter (Stub)
 *
 * Stub implementation of IDocumentRetrievalProtocol.
 * Document retrieval/RAG is not yet implemented for contracts workflow.
 *
 * Future implementation plan:
 * - Integrate with Convex RAG component for vector embeddings
 * - Index policy rules and example agreements for semantic search
 * - Enable AI to search relevant policies during agreement generation
 * - Support versioned document retrieval per agreement version
 */

import type {
  IDocumentRetrievalProtocol,
  ProtocolContext,
  DocumentInput,
  IndexingResult,
  SearchQuery,
  SearchResponse,
  SimilarityQuery,
  Document,
  FilterValue,
} from '@repo/trackframe'

/**
 * Document Retrieval Protocol Adapter (Stub)
 *
 * All methods throw "not implemented" errors.
 * Provides interface contract for future RAG integration.
 */
export class DocumentRetrievalProtocolAdapter implements IDocumentRetrievalProtocol {
  async indexDocument(
    document: DocumentInput,
    context: ProtocolContext,
  ): Promise<IndexingResult> {
    throw new Error(
      'Document retrieval not implemented for contracts workflow. ' +
        'Future: Index policy rules and examples for semantic search.',
    )
  }

  async semanticSearch(
    query: SearchQuery,
    context: ProtocolContext,
  ): Promise<SearchResponse> {
    throw new Error(
      'Semantic search not implemented for contracts workflow. ' +
        'Future: Search policies by semantic meaning to guide agreement generation.',
    )
  }

  async findSimilar(
    query: SimilarityQuery,
    context: ProtocolContext,
  ): Promise<SearchResponse> {
    throw new Error(
      'Document similarity search not implemented. ' +
        'Future: Find similar policy rules or agreement examples.',
    )
  }

  async getDocumentById(id: string, context: ProtocolContext): Promise<Document | null> {
    throw new Error(
      'Document retrieval by ID not implemented. ' +
        'Future: Retrieve indexed policy or example document by ID.',
    )
  }

  async deleteDocument(id: string, context: ProtocolContext): Promise<boolean> {
    throw new Error(
      'Document deletion not implemented. ' +
        'Future: Remove document from RAG index when policy/example is deleted.',
    )
  }

  async getDocumentCount(
    namespace: string,
    filters: FilterValue[] | undefined,
    context: ProtocolContext,
  ): Promise<number> {
    throw new Error(
      'Document count not implemented. ' +
        'Future: Count indexed documents by namespace (e.g., per agreement).',
    )
  }
}
