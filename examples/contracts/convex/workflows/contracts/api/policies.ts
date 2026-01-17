import { query, mutation } from '../../../_generated/server'
import { v } from 'convex/values'
import { assertUserHasScope } from '../../../authorization'
import {
  listActivePolicyRules,
  getPolicyRuleById,
  insertPolicyRule,
  updatePolicyRule,
  deactivatePolicyRule,
  listActiveExampleAgreements,
  getExampleAgreementById,
  insertExampleAgreement,
  updateExampleAgreement,
  deactivateExampleAgreement,
} from '../db'

/**
 * REASONING FOR THIS FILE:
 * - Manages policy rules and example agreements (admin operations)
 * - All operations require admin scopes (read for queries, write for mutations)
 * - Handles file storage integration (upload files, extract text)
 * - Soft deletes via deactivation (preserves history)
 */

// ============================================================================
// Policy Rules
// ============================================================================

/**
 * List active policy rules
 *
 * REASONING:
 * - Returns only active policies (isActive=true)
 * - Supports category filtering for organized display
 * - Read-only operation, requires admin:read scope
 */
export const listPolicyRules = query({
  args: {
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:read')
    return await listActivePolicyRules(ctx.db, args.category)
  },
})

/**
 * Get single policy rule by ID
 */
export const getPolicyRule = query({
  args: { ruleId: v.id('policyRules') },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:read')
    return await getPolicyRuleById(ctx.db, args.ruleId)
  },
})

/**
 * Upload and create new policy rule
 *
 * REASONING:
 * - Accepts file storage ID and extracted text
 * - Text extraction happens client-side or in separate action
 * - Stores reference to file for download/viewing
 * - Stores extracted text for LLM context (fast access)
 * - Requires admin:write scope
 */
export const uploadPolicyRule = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    fileStorageId: v.optional(v.id('_storage')),
    extractedText: v.string(),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:write')

    return await insertPolicyRule(ctx.db, {
      title: args.title,
      description: args.description,
      fileStorageId: args.fileStorageId,
      extractedText: args.extractedText,
      category: args.category,
      isActive: true,
      uploadedAt: Date.now(),
    })
  },
})

/**
 * Update existing policy rule
 */
export const updatePolicy = mutation({
  args: {
    ruleId: v.id('policyRules'),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:write')

    const { ruleId, ...updates } = args
    await updatePolicyRule(ctx.db, ruleId, updates)
  },
})

/**
 * Deactivate policy rule (soft delete)
 *
 * REASONING:
 * - Soft delete preserves audit trail
 * - Policy may be referenced in existing agreements
 * - Simply sets isActive=false, doesn't delete record
 */
export const deactivatePolicy = mutation({
  args: { ruleId: v.id('policyRules') },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:write')
    await deactivatePolicyRule(ctx.db, args.ruleId)
  },
})

// ============================================================================
// Example Agreements (same pattern as policy rules)
// ============================================================================

export const listExampleAgreements = query({
  args: {
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:read')
    return await listActiveExampleAgreements(ctx.db, args.category)
  },
})

export const getExampleAgreement = query({
  args: { exampleId: v.id('exampleAgreements') },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:read')
    return await getExampleAgreementById(ctx.db, args.exampleId)
  },
})

export const uploadExampleAgreement = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    fileStorageId: v.optional(v.id('_storage')),
    extractedText: v.string(),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:write')

    return await insertExampleAgreement(ctx.db, {
      title: args.title,
      description: args.description,
      fileStorageId: args.fileStorageId,
      extractedText: args.extractedText,
      category: args.category,
      isActive: true,
      uploadedAt: Date.now(),
    })
  },
})

export const updateExample = mutation({
  args: {
    exampleId: v.id('exampleAgreements'),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:write')

    const { exampleId, ...updates } = args
    await updateExampleAgreement(ctx.db, exampleId, updates)
  },
})

export const deactivateExample = mutation({
  args: { exampleId: v.id('exampleAgreements') },
  handler: async (ctx, args) => {
    await assertUserHasScope(ctx, 'contracts:admin:write')
    await deactivateExampleAgreement(ctx.db, args.exampleId)
  },
})
