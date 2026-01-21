/**
 * Data Access Protocol Adapter
 *
 * Implements IDataAccessProtocol for contracts workflow.
 * Provides CRUD operations by proxying to generic Convex API endpoints.
 *
 * Architecture:
 * - Thin proxy layer: All operations delegate to generic CRUD API in Convex
 * - Generic API has direct database access (DatabaseReader/DatabaseWriter)
 * - Authorization handled server-side based on modelName
 * - No per-model logic needed - generic approach for all tables
 */

import type {
  IDataAccessProtocol,
  ProtocolContext,
  GetModelsResult,
  GetByIdResult,
  QueryResult,
  QueryCriteria,
  CreateResult,
  UpdateResult,
  DeleteResult,
  FilterGroup,
} from '@repo/trackframe'
import type { ConvexHttpClient } from 'convex/browser'
import { api } from '../../../_generated/api'

/**
 * Data Access Protocol Adapter
 *
 * Proxies all operations to generic CRUD API endpoints in Convex.
 * The actual database access and authorization happens server-side.
 */
export class DataAccessProtocolAdapter implements IDataAccessProtocol {
  constructor(private client: ConvexHttpClient) {}

  async getModels(context: ProtocolContext): Promise<GetModelsResult> {
    return await this.client.query(api.workflows.contracts.api.crud.getModels as any, {})
  }

  async getById(
    modelName: string,
    id: string,
    context: ProtocolContext,
  ): Promise<GetByIdResult> {
    return await this.client.query(api.workflows.contracts.api.crud.genericGetById as any, {
      modelName,
      id,
    })
  }

  async query(
    modelName: string,
    criteria: QueryCriteria,
    context: ProtocolContext,
  ): Promise<QueryResult> {
    return await this.client.query(api.workflows.contracts.api.crud.genericQuery as any, {
      modelName,
      criteria,
    })
  }

  async create(
    modelName: string,
    data: Record<string, any>,
    context: ProtocolContext,
  ): Promise<CreateResult> {
    return await this.client.mutation(api.workflows.contracts.api.crud.genericCreate as any, {
      modelName,
      data,
    })
  }

  async update(
    modelName: string,
    filters: FilterGroup,
    data: Record<string, any>,
    context: ProtocolContext,
  ): Promise<UpdateResult> {
    return await this.client.mutation(api.workflows.contracts.api.crud.genericUpdate as any, {
      modelName,
      filters,
      data,
    })
  }

  async delete(
    modelName: string,
    filters: FilterGroup,
    context: ProtocolContext,
  ): Promise<DeleteResult> {
    return await this.client.mutation(api.workflows.contracts.api.crud.genericDelete as any, {
      modelName,
      filters,
    })
  }
}
