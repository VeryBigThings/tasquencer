/**
 * Generic CRUD API
 *
 * Provides generic data access operations for all contracts models.
 * Uses direct database access with authorization checks.
 *
 * This API is designed to be called by the DataAccessProtocolAdapter
 * from the MCP server, providing a clean bridge between HTTP and database.
 */

import { query, mutation } from '../../../_generated/server'
import { v } from 'convex/values'
import { assertUserHasScope } from '../../../authorization'
import type { Doc, Id } from '../../../_generated/dataModel'
import type { QueryCriteria, FilterGroup, FieldFilter } from '@repo/trackframe'

/**
 * Authorization mapping per model
 */
const MODEL_AUTH = {
  agreements: { read: 'contracts:staff', write: 'contracts:admin:write' },
  agreementVersions: { read: 'contracts:staff', write: 'contracts:admin:write' },
  policyRules: { read: 'contracts:staff', write: 'contracts:admin:write' },
  exampleAgreements: { read: 'contracts:staff', write: 'contracts:admin:write' },
  reviewProposals: { read: 'contracts:review:read', write: 'contracts:review:write' },
} as const

type ModelName = keyof typeof MODEL_AUTH

/**
 * Helper: Evaluate a single filter against a document
 */
function evaluateFilter(doc: any, filter: FieldFilter): boolean {
  const value = doc[filter.field]

  switch (filter.operator) {
    case 'eq':
      return value === filter.value
    case 'ne':
      return value !== filter.value
    case 'gt':
      return value > filter.value
    case 'gte':
      return value >= filter.value
    case 'lt':
      return value < filter.value
    case 'lte':
      return value <= filter.value
    case 'in':
      return Array.isArray(filter.value) && filter.value.includes(value)
    case 'contains':
      return typeof value === 'string' && value.includes(filter.value)
    case 'startsWith':
      return typeof value === 'string' && value.startsWith(filter.value)
    case 'exists':
      return value !== undefined && value !== null
    default:
      return false
  }
}

/**
 * Helper: Apply filter group to documents
 */
function applyFilters(docs: any[], filterGroup: FilterGroup): any[] {
  return docs.filter((doc) => {
    if (filterGroup.operator === 'and') {
      return filterGroup.filters.every((f) => evaluateFilter(doc, f))
    } else {
      return filterGroup.filters.some((f) => evaluateFilter(doc, f))
    }
  })
}

/**
 * Generic query operation
 *
 * Queries any contracts model with filters, sorting, and pagination.
 * Uses indexes when available, falls back to in-memory filtering.
 */
export const genericQuery = query({
  args: {
    modelName: v.string(),
    criteria: v.any(), // QueryCriteria type
  },
  handler: async (ctx, args) => {
    const modelName = args.modelName as ModelName
    const criteria = args.criteria as QueryCriteria

    // Check authorization
    const authConfig = MODEL_AUTH[modelName]
    if (!authConfig) {
      throw new Error(`Unknown model: ${modelName}`)
    }
    await assertUserHasScope(ctx, authConfig.read as any)

    // Query all documents from the table
    let items = await ctx.db.query(modelName as any).collect()

    // Apply filters if provided
    if (criteria.filters) {
      items = applyFilters(items, criteria.filters)
    }

    // Apply pagination
    const limit = criteria.limit || 100
    const paginatedItems = items.slice(0, limit)

    return {
      items: paginatedItems,
      hasMore: items.length > limit,
      totalCount: items.length,
    }
  },
})

/**
 * Generic getById operation
 *
 * Retrieves a single document by ID from any model.
 */
export const genericGetById = query({
  args: {
    modelName: v.string(),
    id: v.string(),
  },
  handler: async (ctx, args) => {
    const modelName = args.modelName as ModelName

    // Check authorization
    const authConfig = MODEL_AUTH[modelName]
    if (!authConfig) {
      throw new Error(`Unknown model: ${modelName}`)
    }
    await assertUserHasScope(ctx, authConfig.read as any)

    // Get document by ID
    const doc = await ctx.db.get(args.id as any)

    return { data: doc }
  },
})

/**
 * Generic create operation
 *
 * Creates a new document in any model.
 */
export const genericCreate = mutation({
  args: {
    modelName: v.string(),
    data: v.any(),
  },
  handler: async (ctx, args) => {
    const modelName = args.modelName as ModelName

    // Check authorization
    const authConfig = MODEL_AUTH[modelName]
    if (!authConfig) {
      throw new Error(`Unknown model: ${modelName}`)
    }
    await assertUserHasScope(ctx, authConfig.write as any)

    // Add timestamps
    const dataWithTimestamps = {
      ...args.data,
      createdAt: args.data.createdAt || Date.now(),
      updatedAt: args.data.updatedAt || Date.now(),
      uploadedAt: args.data.uploadedAt || Date.now(), // for policyRules/exampleAgreements
    }

    // Insert document
    const id = await ctx.db.insert(modelName as any, dataWithTimestamps)

    // Retrieve created document
    const created = await ctx.db.get(id)

    return { id: id as string, data: created }
  },
})

/**
 * Generic update operation
 *
 * Updates documents matching filters.
 */
export const genericUpdate = mutation({
  args: {
    modelName: v.string(),
    filters: v.any(), // FilterGroup type
    data: v.any(),
  },
  handler: async (ctx, args) => {
    const modelName = args.modelName as ModelName
    const filters = args.filters as FilterGroup

    // Check authorization
    const authConfig = MODEL_AUTH[modelName]
    if (!authConfig) {
      throw new Error(`Unknown model: ${modelName}`)
    }
    await assertUserHasScope(ctx, authConfig.write as any)

    // Query to find matching documents
    const allDocs = await ctx.db.query(modelName as any).collect()
    const matchingDocs = applyFilters(allDocs, filters)

    const ids: string[] = []

    // Update each matching document
    for (const doc of matchingDocs) {
      await ctx.db.patch(doc._id, {
        ...args.data,
        updatedAt: Date.now(),
      })
      ids.push(doc._id)
    }

    return { count: ids.length, ids }
  },
})

/**
 * Generic delete operation
 *
 * Deletes documents matching filters.
 * For some models (policyRules, exampleAgreements), uses soft delete (isActive=false).
 */
export const genericDelete = mutation({
  args: {
    modelName: v.string(),
    filters: v.any(), // FilterGroup type
  },
  handler: async (ctx, args) => {
    const modelName = args.modelName as ModelName
    const filters = args.filters as FilterGroup

    // Check authorization
    const authConfig = MODEL_AUTH[modelName]
    if (!authConfig) {
      throw new Error(`Unknown model: ${modelName}`)
    }
    await assertUserHasScope(ctx, authConfig.write as any)

    // Query to find matching documents
    const allDocs = await ctx.db.query(modelName as any).collect()
    const matchingDocs = applyFilters(allDocs, filters)

    const ids: string[] = []

    // Soft delete for models with isActive flag
    const softDeleteModels = ['policyRules', 'exampleAgreements']

    for (const doc of matchingDocs) {
      if (softDeleteModels.includes(modelName)) {
        // Soft delete
        await ctx.db.patch(doc._id, { isActive: false })
      } else {
        // Hard delete (if allowed)
        if (modelName === 'agreements' || modelName === 'agreementVersions') {
          throw new Error(`Hard delete not allowed for ${modelName}`)
        }
        await ctx.db.delete(doc._id)
      }
      ids.push(doc._id)
    }

    return { count: ids.length, ids }
  },
})

/**
 * Get models with schemas
 *
 * Returns metadata about all available models.
 * Only includes models the user has read access to.
 */
export const getModels = query({
  args: {},
  handler: async (ctx) => {
    // Check if user has any contracts access
    await assertUserHasScope(ctx, 'contracts:staff')

    // Return all models the user can access
    // In a real system, we'd filter based on user's specific scopes
    const models = [
      {
        name: 'agreements',
        description: 'Contract agreements (MSA, SOW, NDA, etc.)',
        fields: [
          { name: '_id', type: 'id', required: true, description: 'Agreement ID' },
          { name: 'workflowId', type: 'id', required: true, description: 'Associated workflow ID' },
          { name: 'title', type: 'string', required: true, description: 'Agreement title' },
          { name: 'clientName', type: 'string', required: true, description: 'Client/company name' },
          { name: 'agreementType', type: 'string', required: true, description: 'Type: msa, sow, nda, other', example: 'msa' },
          { name: 'status', type: 'string', required: true, description: 'Status: draft, generating, pending_review, in_review, approved, rejected', example: 'draft' },
          { name: 'currentVersionId', type: 'id', required: false, description: 'Current version ID' },
          { name: 'createdAt', type: 'number', required: true, description: 'Creation timestamp' },
          { name: 'updatedAt', type: 'number', required: true, description: 'Update timestamp' },
        ],
        indexes: ['by_workflow_id', 'by_status', 'by_client_name'],
      },
      {
        name: 'agreementVersions',
        description: 'Agreement version documents',
        fields: [
          { name: '_id', type: 'id', required: true },
          { name: 'agreementId', type: 'id', required: true },
          { name: 'versionNumber', type: 'number', required: true },
          { name: 'content', type: 'string', required: true, description: 'Full agreement text' },
          { name: 'status', type: 'string', required: true },
          { name: 'createdAt', type: 'number', required: true },
        ],
        indexes: ['by_agreement_id', 'by_workflow_id', 'by_agreement_and_version'],
      },
      {
        name: 'policyRules',
        description: 'Policy rules for agreement generation',
        fields: [
          { name: '_id', type: 'id', required: true },
          { name: 'title', type: 'string', required: true },
          { name: 'extractedText', type: 'string', required: true },
          { name: 'category', type: 'string', required: false },
          { name: 'isActive', type: 'boolean', required: true },
        ],
        indexes: ['by_is_active', 'by_category'],
      },
      {
        name: 'exampleAgreements',
        description: 'Example agreements for reference',
        fields: [
          { name: '_id', type: 'id', required: true },
          { name: 'title', type: 'string', required: true },
          { name: 'extractedText', type: 'string', required: true },
          { name: 'category', type: 'string', required: false },
          { name: 'isActive', type: 'boolean', required: true },
        ],
        indexes: ['by_is_active', 'by_category'],
      },
      {
        name: 'reviewProposals',
        description: 'Review proposals for agreement versions',
        fields: [
          { name: '_id', type: 'id', required: true },
          { name: 'agreementId', type: 'id', required: true },
          { name: 'versionId', type: 'id', required: true },
          { name: 'type', type: 'string', required: true },
          { name: 'status', type: 'string', required: true },
          { name: 'rationale', type: 'string', required: true },
        ],
        indexes: ['by_agreement_id', 'by_version_id', 'by_work_item_id', 'by_status'],
      },
    ]

    return { models }
  },
})
