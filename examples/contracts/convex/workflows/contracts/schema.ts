import { defineTable } from 'convex/server'
import { v } from 'convex/values'
import { defineWorkItemMetadataTable } from '@repo/tasquencer'

// Aggregate root - 1:1 with workflow
const agreements = defineTable({
  workflowId: v.id('tasquencerWorkflows'), // Required - 1:1 relationship
  title: v.string(),
  clientName: v.string(),
  agreementType: v.union(
    v.literal('msa'),
    v.literal('sow'),
    v.literal('nda'),
    v.literal('other'),
  ),
  status: v.union(
    v.literal('draft'),
    v.literal('generating'),
    v.literal('pending_review'),
    v.literal('in_review'),
    v.literal('approved'),
    v.literal('rejected'),
  ),
  currentVersionId: v.optional(v.id('agreementVersions')),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index('by_workflow_id', ['workflowId'])
  .index('by_status', ['status'])
  .index('by_client_name', ['clientName'])

// Child entity - optional workflow for sub-workflows
const agreementVersions = defineTable({
  agreementId: v.id('agreements'),
  workflowId: v.optional(v.id('tasquencerWorkflows')), // Optional - for version sub-workflows
  versionNumber: v.number(),
  content: v.string(), // Full agreement text
  generatedWithPolicies: v.array(v.id('policyRules')),
  generatedWithExamples: v.array(v.id('exampleAgreements')),
  status: v.union(
    v.literal('draft'),
    v.literal('generating'),
    v.literal('ready'),
    v.literal('archived'),
  ),
  notes: v.optional(v.string()),
  createdAt: v.number(),
})
  .index('by_agreement_id', ['agreementId'])
  .index('by_workflow_id', ['workflowId'])
  .index('by_agreement_and_version', ['agreementId', 'versionNumber'])

// Policy rules - no workflow, admin-managed
const policyRules = defineTable({
  title: v.string(),
  description: v.optional(v.string()),
  fileStorageId: v.optional(v.id('_storage')), // Convex file storage reference (optional for text-only policies)
  extractedText: v.string(), // Text content for LLM context
  category: v.optional(v.string()), // e.g., 'payment_terms', 'liability', 'termination'
  isActive: v.boolean(),
  uploadedAt: v.number(),
})
  .index('by_is_active', ['isActive'])
  .index('by_category', ['category'])

// Example agreements - no workflow, admin-managed
const exampleAgreements = defineTable({
  title: v.string(),
  description: v.optional(v.string()),
  fileStorageId: v.optional(v.id('_storage')), // Convex file storage reference (optional for text-only examples)
  extractedText: v.string(), // Text content for LLM context
  category: v.optional(v.string()), // e.g., 'msa', 'sow', 'nda'
  isActive: v.boolean(),
  uploadedAt: v.number(),
})
  .index('by_is_active', ['isActive'])
  .index('by_category', ['category'])

// Review proposals - no workflow, links to work items
const reviewProposals = defineTable({
  agreementId: v.id('agreements'),
  versionId: v.id('agreementVersions'),
  workItemId: v.optional(v.id('tasquencerWorkItems')), // Link to review work item
  type: v.union(
    v.literal('addition'),
    v.literal('deletion'),
    v.literal('modification'),
  ),
  section: v.string(), // Section identifier or heading
  originalText: v.optional(v.string()), // For modifications and deletions
  proposedText: v.optional(v.string()), // New text to add or replacement text (omit for deletions)
  rationale: v.string(), // LLM explanation for this change
  status: v.union(
    v.literal('pending'),
    v.literal('accepted'),
    v.literal('rejected'),
  ),
  reviewedAt: v.optional(v.number()),
  createdAt: v.number(),
})
  .index('by_agreement_id', ['agreementId'])
  .index('by_version_id', ['versionId'])
  .index('by_work_item_id', ['workItemId'])
  .index('by_status', ['status'])

// Work item metadata table with typed payload
const contractsWorkItems = defineWorkItemMetadataTable('agreements').withPayload(
  v.union(
    v.object({
      type: v.literal('setupPolicies'),
      taskName: v.string(),
      priority: v.union(v.literal('routine'), v.literal('urgent')),
    }),
    v.object({
      type: v.literal('generateAgreement'),
      taskName: v.string(),
      priority: v.union(v.literal('routine'), v.literal('urgent')),
    }),
    v.object({
      type: v.literal('uploadClientDraft'),
      taskName: v.string(),
      priority: v.union(v.literal('routine'), v.literal('urgent')),
    }),
    v.object({
      type: v.literal('runReview'),
      taskName: v.string(),
      priority: v.union(v.literal('routine'), v.literal('urgent')),
      versionId: v.id('agreementVersions'),
    }),
    v.object({
      type: v.literal('applyProposals'),
      taskName: v.string(),
      priority: v.union(v.literal('routine'), v.literal('urgent')),
      versionId: v.id('agreementVersions'),
    }),
  ),
)

export default {
  agreements,
  agreementVersions,
  policyRules,
  exampleAgreements,
  reviewProposals,
  contractsWorkItems,
}
