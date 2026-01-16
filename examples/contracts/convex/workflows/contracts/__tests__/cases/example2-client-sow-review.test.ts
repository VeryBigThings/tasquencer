/**
 * Example 2: Client-Submitted SOW Review for "Project Apollo"
 *
 * SCENARIO MAPPING TO OUR WORKFLOW:
 * - Spec describes: Client sends SOW → Upload → Review → Get proposals → Apply changes
 * - Our implementation: uploadClientDraft task → runReview task (auto LLM) → applyProposals task
 *
 * WHAT THIS TEST VERIFIES:
 * - User can upload client-provided SOW
 * - LLM reviews SOW against policies
 * - Generates specific change proposals (8 proposals in example)
 * - User can accept some and reject others (5 of 8 accepted)
 * - Proposal statuses updated correctly
 * - Agreement reaches final state
 */

// Mock LLM with both generation and review responses
// REASONING: Workflow is sequential, runs generation first, then review
vi.mock('ai', async () => {
  const actual = await vi.importActual('ai')
  return {
    ...actual,
    generateText: vi.fn(async ({ system }) => {
      // Handle generation prompt
      if (system?.includes('legal contract generation assistant')) {
        // REASONING: Must be >100 chars to pass validateGeneratedAgreement()
        return {
          text: `STATEMENT OF WORK

This SOW is auto-generated but will be replaced by client upload.
This text exists only to pass validation and allow workflow to advance.
The actual client SOW will be uploaded in the next step.

Standard clauses and terms would appear here...`,
        }
      }

      // Handle review prompt - Return 8 proposals as per example
      if (system?.includes('legal contract reviewer')) {
        return {
          text: JSON.stringify({
            proposals: [
              {
                type: 'modification',
                section: 'Payment Terms',
                originalText: 'Payment due Net 60',
                proposedText: 'Payment due Net 45',
                rationale: 'Company policy requires Net 45 payment terms',
              },
              {
                type: 'modification',
                section: 'Rates',
                originalText: 'Senior Developer: $120/hr',
                proposedText: 'Senior Developer: $150/hr',
                rationale: 'Rate below company minimum of $150/hr',
              },
              {
                type: 'addition',
                section: 'Intellectual Property',
                proposedText: 'All work product and IP created under this SOW shall be owned by Client.',
                rationale: 'Missing required IP ownership clause',
              },
              {
                type: 'modification',
                section: 'Termination',
                originalText: 'Termination notice: 30 days',
                proposedText: 'Termination notice: 60 days',
                rationale: 'Policy requires 60-day termination notice',
              },
              {
                type: 'addition',
                section: 'Expenses',
                proposedText: 'Travel expenses will be reimbursed at actual cost with receipts.',
                rationale: 'Missing required expense reimbursement terms',
              },
              {
                type: 'modification',
                section: 'Liability',
                originalText: 'No liability cap',
                proposedText: 'Liability capped at $500,000',
                rationale: 'Policy requires liability limitation',
              },
              {
                type: 'addition',
                section: 'Confidentiality',
                proposedText: 'Both parties agree to maintain confidentiality of proprietary information.',
                rationale: 'Standard confidentiality clause required',
              },
              {
                type: 'modification',
                section: 'Governing Law',
                originalText: 'Governed by laws of Delaware',
                proposedText: 'Governed by laws of California',
                rationale: 'Company policy requires California governing law',
              },
            ],
          }),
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

describe('Example 2: Client-Submitted SOW Review for Project Apollo', () => {
  it('reviews client SOW, generates 8 proposals, user accepts 5 and rejects 3', async () => {
    const t = setup()

    // Setup authorization
    await setupContractsAuthorization(t)

    // Create reviewer user with BOTH admin and review scopes
    // REASONING: User needs admin:write for setupPolicies AND review:write for upload/apply
    const userId = await createUser(t)

    // Add to admin group (for setupPolicies)
    const adminGroup = await t.query(components.tasquencerAuthorization.api.getGroupByName, {
      name: 'contracts_admin_team',
    })
    if (adminGroup) {
      await t.mutation(components.tasquencerAuthorization.api.addUserToAuthGroup, {
        userId,
        groupId: adminGroup._id,
      })
    }

    // Add to review group (for uploadClientDraft and applyProposals)
    const reviewGroup = await t.query(components.tasquencerAuthorization.api.getGroupByName, {
      name: 'contracts_review_team',
    })
    if (reviewGroup) {
      await t.mutation(components.tasquencerAuthorization.api.addUserToAuthGroup, {
        userId,
        groupId: reviewGroup._id,
      })
    }

    const mockAuthUser = makeMockAuthUser(userId)
    vi.spyOn(authComponent, 'safeGetAuthUser').mockResolvedValue(mockAuthUser)
    vi.spyOn(authComponent, 'getAuthUser').mockResolvedValue(mockAuthUser)

    // Upload policy rules
    await t.run(async (ctx) => {
      const policyFile = await ctx.storage.store(
        new Blob(['Policy content'], { type: 'text/plain' }),
      )
      await ctx.db.insert('policyRules', {
        title: 'SOW Policies',
        fileStorageId: policyFile,
        extractedText: 'Net 45, $150/hr minimum, 60-day notice',
        isActive: true,
        uploadedAt: Date.now(),
      })
    })

    // Initialize workflow
    // MAPS TO: Client sends SOW for "Project Apollo" with "NASA"
    const workflowId = await t.mutation(
      api.workflows.contracts.api.workflow.initializeRootWorkflow,
      {
        payload: {
          title: 'Statement of Work - Project Apollo',
          clientName: 'NASA',
          agreementType: 'sow',
        },
      },
    )

    await waitForFlush(t)

    // Complete setupPolicies (skip for brevity)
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
      args: { name: 'setupPolicies', payload: { policiesUploaded: 1, examplesUploaded: 0 } },
    })

    // Wait for generateAgreement to complete (auto-trigger with LLM)
    // REASONING: Even though we're uploading client draft, workflow is sequential
    // Must go through generateAgreement first, then upload
    // LLM mock returns MSA text, task completes automatically
    await waitForFlush(t)

    // Verify generateAgreement completed
    // REASONING: Ensures workflow advanced correctly before upload step
    let taskStates = await t.run(async (ctx) => {
      return await getWorkflowTaskStates(ctx.db, {
        workflowName: 'contractAgreement',
        workflowId,
      })
    })
    expect(taskStates.generateAgreement).toBe('completed')

    // Upload client's SOW
    // MAPS TO: Client sends their SOW via email, user uploads
    const uploadWorkItem = await t.run(async (ctx) => {
      const allWorkItems = await ctx.db.query('tasquencerWorkItems').collect()
      return allWorkItems.find(
        (wi) => wi.name === 'uploadClientDraft' && wi.parent.workflowId === workflowId,
      )
    })

    await t.mutation(api.workflows.contracts.api.workflow.startWorkItem, {
      workItemId: uploadWorkItem!._id,
      args: { name: 'uploadClientDraft' },
    })

    await t.mutation(api.workflows.contracts.api.workflow.completeWorkItem, {
      workItemId: uploadWorkItem!._id,
      args: {
        name: 'uploadClientDraft',
        payload: {
          clientDraftStorageId: 'mock-file',
          clientDraftText: `SOW for Project Apollo

Payment Terms: Net 60
Senior Developer Rate: $120/hr
Termination Notice: 30 days
[Client's original terms...]`,
          notes: 'Client submitted their standard SOW template',
        },
      },
    })

    // Wait for runReview (auto LLM review)
    // MAPS TO: System runs policy review, generates 8 proposals
    await waitForFlush(t)

    // Verify 8 proposals generated
    const agreement = await t.run(async (ctx) => {
      return await ctx.db
        .query('agreements')
        .withIndex('by_workflow_id', (q) => q.eq('workflowId', workflowId))
        .unique()
    })

    const proposals = await t.run(async (ctx) => {
      return await ctx.db
        .query('reviewProposals')
        .withIndex('by_agreement_id', (q) => q.eq('agreementId', agreement!._id))
        .collect()
    })

    // MAPS TO: 8 proposals generated with specific before/after text
    expect(proposals).toHaveLength(8)
    expect(proposals[0].section).toBe('Payment Terms')
    expect(proposals[0].originalText).toContain('Net 60')
    expect(proposals[0].proposedText).toContain('Net 45')
    expect(proposals[1].section).toBe('Rates')
    expect(proposals[2].type).toBe('addition') // IP clause

    // Apply proposals: Accept 5, Reject 3
    // MAPS TO: User accepts 5 of 8 proposals
    const applyWorkItem = await t.run(async (ctx) => {
      const allWorkItems = await ctx.db.query('tasquencerWorkItems').collect()
      return allWorkItems.find(
        (wi) => wi.name === 'applyProposals' && wi.parent.workflowId === workflowId,
      )
    })

    await t.mutation(api.workflows.contracts.api.workflow.startWorkItem, {
      workItemId: applyWorkItem!._id,
      args: { name: 'applyProposals' },
    })

    await t.mutation(api.workflows.contracts.api.workflow.completeWorkItem, {
      workItemId: applyWorkItem!._id,
      args: {
        name: 'applyProposals',
        payload: {
          acceptedProposalIds: [
            proposals[0]._id, // Payment terms
            proposals[1]._id, // Rates
            proposals[2]._id, // IP clause
            proposals[4]._id, // Expenses
            proposals[5]._id, // Liability
          ],
          rejectedProposalIds: [
            proposals[3]._id, // Termination (client keeps 30 days)
            proposals[6]._id, // Confidentiality (reject)
            proposals[7]._id, // Governing law (reject)
          ],
          finalStatus: 'approved',
        },
      },
    })

    // Verify proposal statuses
    const updatedProposals = await t.run(async (ctx) => {
      return await ctx.db
        .query('reviewProposals')
        .withIndex('by_agreement_id', (q) => q.eq('agreementId', agreement!._id))
        .collect()
    })

    const acceptedCount = updatedProposals.filter((p) => p.status === 'accepted').length
    const rejectedCount = updatedProposals.filter((p) => p.status === 'rejected').length

    // MAPS TO: 5 accepted, 3 rejected
    expect(acceptedCount).toBe(5)
    expect(rejectedCount).toBe(3)

    // Verify workflow completed
    const finalWorkflow = await t.run(async (ctx) => {
      return await ctx.db.get(workflowId)
    })
    expect(finalWorkflow?.state).toBe('completed')

    // Verify agreement approved
    const finalAgreement = await t.run(async (ctx) => {
      return await ctx.db.get(agreement!._id)
    })
    expect(finalAgreement?.status).toBe('approved')

    /**
     * TEST COVERAGE:
     * ✓ Client SOW upload workflow
     * ✓ LLM generates 8 specific proposals with before/after text
     * ✓ Proposals include modifications and additions
     * ✓ User selectively accepts 5 and rejects 3
     * ✓ Proposal statuses updated in bulk
     * ✓ Agreement reaches final approved state
     * ✓ Workflow completes successfully
     *
     * NOTE: Example mentions creating SOW v2 with changes applied,
     * but our current implementation doesn't auto-create new versions
     * from accepted proposals (would need additional feature).
     */
  })
})
