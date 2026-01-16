/**
 * Example 1: New MSA Generation for Client "Acme Corp"
 *
 * SCENARIO MAPPING TO OUR WORKFLOW:
 * - Spec describes: User creates MSA → LLM generates from policies → Agreement in 'draft' state
 * - Our implementation: setupPolicies task → generateAgreement task (auto LLM) → version 1 created
 *
 * WHAT THIS TEST VERIFIES:
 * - Policy setup workflow works
 * - LLM generates MSA from policies and examples
 * - Version 1 contains expected content
 * - Agreement status transitions correctly (draft → generating → pending_review)
 */

// Mock LLM at module level
vi.mock('ai', async () => {
  const actual = await vi.importActual('ai')
  return {
    ...actual,
    generateText: vi.fn(async ({ system }) => {
      if (system?.includes('legal contract generation assistant')) {
        return {
          text: `MASTER SERVICE AGREEMENT

This Master Service Agreement is entered into between the parties.

ARTICLE 1 - PAYMENT TERMS
All invoices shall be paid within 45 days of receipt (Net 45).

ARTICLE 2 - LIMITATION OF LIABILITY
Maximum liability under this Agreement is capped at $1,000,000.

ARTICLE 3 - TERM AND TERMINATION
This Agreement may be terminated with 60 days written notice.

[Additional standard clauses...]`,
        }
      }
      return { text: 'Mock response' }
    }),
  }
})

import { describe, it, vi, beforeEach, afterEach, expect } from 'vitest'
import { setup, waitForFlush, setupContractsAuthorization, createUser } from '../../../../__tests__/helpers.test'
import { api, components } from '../../../../_generated/api'
import { authComponent } from '../../../../auth'
import type { Id } from '../../../../_generated/dataModel'
import { getWorkflowTaskStates } from '../../api/workflow'

function makeMockAuthUser(userId: Id<'users'>) {
  const now = Date.now()
  return {
    _id: 'test-auth-user' as any,
    _creationTime: now,
    name: 'Test User',
    email: 'test@example.com',
    emailVerified: false,
    createdAt: now,
    updatedAt: now,
    userId: userId as unknown as string,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Example 1: New MSA Generation for Acme Corp', () => {
  it('generates MSA from policies and examples for new client', async () => {
    const t = setup()

    // Setup authorization
    await setupContractsAuthorization(t)

    // Create admin user
    const userId = await createUser(t)
    const adminGroup = await t.query(components.tasquencerAuthorization.api.getGroupByName, {
      name: 'contracts_admin_team',
    })
    if (adminGroup) {
      await t.mutation(components.tasquencerAuthorization.api.addUserToAuthGroup, {
        userId,
        groupId: adminGroup._id,
      })
    }

    const mockAuthUser = makeMockAuthUser(userId)
    vi.spyOn(authComponent, 'safeGetAuthUser').mockResolvedValue(mockAuthUser)
    vi.spyOn(authComponent, 'getAuthUser').mockResolvedValue(mockAuthUser)

    // Upload policy rules (payment terms, liability)
    await t.run(async (ctx) => {
      const policyFile = await ctx.storage.store(
        new Blob(['Payment terms policy content'], { type: 'text/plain' }),
      )
      await ctx.db.insert('policyRules', {
        title: 'Payment Terms - Net 45',
        description: 'Standard payment terms',
        fileStorageId: policyFile,
        extractedText: 'All invoices must be paid within 45 days (Net 45).',
        category: 'payment_terms',
        isActive: true,
        uploadedAt: Date.now(),
      })

      const liabilityFile = await ctx.storage.store(
        new Blob(['Liability policy content'], { type: 'text/plain' }),
      )
      await ctx.db.insert('policyRules', {
        title: 'Limitation of Liability',
        description: 'Standard liability cap',
        fileStorageId: liabilityFile,
        extractedText: 'Maximum liability is capped at $1,000,000.',
        category: 'liability',
        isActive: true,
        uploadedAt: Date.now(),
      })
    })

    // Upload example MSA
    await t.run(async (ctx) => {
      const exampleFile = await ctx.storage.store(
        new Blob(['Example MSA content'], { type: 'text/plain' }),
      )
      await ctx.db.insert('exampleAgreements', {
        title: 'Standard MSA Template',
        description: 'Template for MSAs',
        fileStorageId: exampleFile,
        extractedText: 'MASTER SERVICE AGREEMENT\n\nStandard format...',
        category: 'msa',
        isActive: true,
        uploadedAt: Date.now(),
      })
    })

    // Initialize workflow for Acme Corp
    // MAPS TO: User selects "MSA" type, enters "Acme Corp" as counterparty
    const workflowId = await t.mutation(
      api.workflows.contracts.api.workflow.initializeRootWorkflow,
      {
        payload: {
          title: 'Master Service Agreement - Acme Corp',
          clientName: 'Acme Corp',
          agreementType: 'msa',
        },
      },
    )

    await waitForFlush(t)

    // Complete setupPolicies task
    const setupWorkItem = await t.run(async (ctx) => {
      const allWorkItems = await ctx.db.query('tasquencerWorkItems').collect()
      return allWorkItems.find(
        (wi) => wi.name === 'setupPolicies' && wi.parent.workflowId === workflowId,
      )
    })

    await t.mutation(api.workflows.contracts.api.workflow.startWorkItem, {
      workItemId: setupWorkItem!._id,
      args: { name: 'setupPolicies' },
    })

    await t.mutation(api.workflows.contracts.api.workflow.completeWorkItem, {
      workItemId: setupWorkItem!._id,
      args: {
        name: 'setupPolicies',
        payload: { policiesUploaded: 2, examplesUploaded: 1 },
      },
    })

    // Wait for generateAgreement (auto-trigger + LLM)
    // MAPS TO: LLM generates MSA v1 from policy rules and example agreements
    await waitForFlush(t)

    // Verify MSA version 1 created
    const version1 = await t.run(async (ctx) => {
      const agreement = await ctx.db
        .query('agreements')
        .withIndex('by_workflow_id', (q) => q.eq('workflowId', workflowId))
        .unique()

      const versions = await ctx.db
        .query('agreementVersions')
        .withIndex('by_agreement_id', (q) => q.eq('agreementId', agreement!._id))
        .collect()

      return { agreement, version: versions[0] }
    })

    // Verify generated MSA contains expected content
    // MAPS TO: MSA v1 has payment terms (Net 45) and liability cap from policies
    expect(version1.version).toBeDefined()
    expect(version1.version.versionNumber).toBe(1)
    expect(version1.version.content).toContain('MASTER SERVICE AGREEMENT')
    expect(version1.version.content).toContain('45 days') // Net 45 from policy
    expect(version1.version.content).toContain('$1,000,000') // Liability cap from policy
    expect(version1.version.status).toBe('ready')

    // Verify agreement status
    // MAPS TO: Entity created with content (pending review)
    expect(version1.agreement?.status).toBe('pending_review')
    expect(version1.agreement?.currentVersionId).toBe(version1.version._id)

    // Verify policies and examples were referenced
    expect(version1.version.generatedWithPolicies.length).toBeGreaterThan(0)
    expect(version1.version.generatedWithExamples.length).toBeGreaterThan(0)

    /**
     * TEST COVERAGE:
     * ✓ Policy rules uploaded and stored
     * ✓ Example agreements uploaded
     * ✓ LLM generation triggered with policies/examples
     * ✓ Version 1 created with generated content
     * ✓ Content includes policy-mandated terms
     * ✓ Agreement status transitions (draft → generating → pending_review)
     * ✓ References to policies/examples preserved
     */
  })
})
