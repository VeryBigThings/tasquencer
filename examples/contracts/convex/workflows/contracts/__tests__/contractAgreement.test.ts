/**
 * Contract Agreement Workflow Integration Tests
 *
 * REASONING FOR THESE TESTS:
 * - Verify complete workflow lifecycle from initialization to completion
 * - Test work item claiming and state transitions
 * - Validate authorization enforcement
 * - Mock LLM responses to avoid external API calls
 * - Ensure workflow state synchronizes with domain state
 */

/**
 * REASONING FOR LLM MOCKING AT MODULE LEVEL:
 * - Vitest requires vi.mock() to be hoisted (called before imports)
 * - Mock must be at top of file, not in beforeEach
 * - This intercepts all calls to 'ai' package's generateText
 */
vi.mock('ai', async () => {
  const actual = await vi.importActual('ai')
  return {
    ...actual,
    generateText: vi.fn(async ({ system }) => {
      // Generation prompt → return mock agreement
      if (system?.includes('legal contract generation assistant')) {
        return {
          text: `MASTER SERVICE AGREEMENT

This Agreement is entered into as of [Date].

1. PARTIES
Parties as specified.

2. PAYMENT TERMS
All invoices shall be paid within 30 days of receipt.

3. LIABILITY
Maximum liability is capped at $1,000,000.

4. SIGNATURES
[Signature blocks]`,
        }
      }

      // Review prompt → return mock proposals JSON
      if (system?.includes('legal contract reviewer')) {
        return {
          text: JSON.stringify({
            proposals: [
              {
                type: 'modification',
                section: 'Payment Terms',
                originalText: 'Payment due in 60 days',
                proposedText: 'Payment due in 30 days',
                rationale: 'Company policy requires 30-day payment terms',
              },
              {
                type: 'addition',
                section: 'Liability',
                proposedText: 'Liability cap of $1,000,000',
                rationale: 'Standard liability protection required',
              },
            ],
          }),
        }
      }

      return { text: 'Mock LLM response' }
    }),
  }
})

import { describe, it, vi, beforeEach, afterEach, expect } from 'vitest'
import { setup, waitForFlush, setupContractsAuthorization, createUser } from '../../../__tests__/helpers.test'
import { api, components } from '../../../_generated/api'
import { authComponent } from '../../../auth'
import type { Id } from '../../../_generated/dataModel'
import { getWorkflowTaskStates } from '../api/workflow'

// Mock auth user helper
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

describe('Contract Agreement Workflow', () => {
  describe('Happy Path', () => {
    it('completes full workflow: initialize → setup → generate → upload → review → apply → complete', async () => {
      /**
       * REASONING FOR THIS TEST:
       * - Tests the complete workflow lifecycle
       * - Verifies each task enables in sequence
       * - Confirms work items are created correctly
       * - Validates domain state updates at each step
       * - Ensures workflow reaches 'completed' state
       */
      const t = setup()

      // Step 1: Initialize workflow
      // REASONING: Creates agreement aggregate root via workflow actions
      const workflowId = await t.mutation(
        api.workflows.contracts.api.workflow.initializeRootWorkflow,
        {
          payload: {
            title: 'Test MSA Agreement',
            clientName: 'ACME Corporation',
            agreementType: 'msa',
          },
        },
      )

      // Flush to allow workflow to process
      // REASONING: Workflow initialization triggers task onEnabled activities
      // These activities initialize work items asynchronously
      await waitForFlush(t)

      // Verify workflow initialized
      const workflow = await t.run(async (ctx) => {
        return await ctx.db.get(workflowId)
      })
      expect(workflow).toBeDefined()
      expect(workflow?.state).toBe('initialized')

      // Verify agreement created
      const agreement = await t.run(async (ctx) => {
        const agreements = await ctx.db
          .query('agreements')
          .withIndex('by_workflow_id', (q) => q.eq('workflowId', workflowId))
          .unique()
        return agreements
      })
      expect(agreement).toBeDefined()
      expect(agreement?.title).toBe('Test MSA Agreement')
      expect(agreement?.status).toBe('draft')

      // Step 2: Setup authorization
      // REASONING: Create groups and roles before work items can be claimed
      await setupContractsAuthorization(t)

      // Step 3: Create and authenticate admin user
      // REASONING: setupPolicies requires contracts:admin:write scope
      const userId = await createUser(t)

      // Add user to admin group
      // REASONING: Use components API (not api.internal) for authorization component
      const adminGroup = await t.query(components.tasquencerAuthorization.api.getGroupByName, {
        name: 'contracts_admin_team',
      })
      if (adminGroup) {
        await t.mutation(components.tasquencerAuthorization.api.addUserToAuthGroup, {
          userId,
          groupId: adminGroup._id,
        })
      }

      // Mock auth
      const mockAuthUser = makeMockAuthUser(userId)
      const safeAuthSpy = vi.spyOn(authComponent, 'safeGetAuthUser').mockResolvedValue(mockAuthUser)
      const authSpy = vi.spyOn(authComponent, 'getAuthUser').mockResolvedValue(mockAuthUser)

      // Step 4: Upload a policy rule
      // REASONING: setupPolicies task requires at least one active policy
      await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Payment terms: Net 30 days'], { type: 'text/plain' }),
        )

        await ctx.db.insert('policyRules', {
          title: 'Payment Terms',
          fileStorageId: fileId,
          extractedText: 'All invoices must be paid within 30 days of receipt.',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      // Step 5: Verify setupPolicies task is enabled
      // REASONING: Call getWorkflowTaskStates directly (not through api)
      let taskStates = await t.run(async (ctx) => {
        return await getWorkflowTaskStates(ctx.db, {
          workflowName: 'contractAgreement',
          workflowId,
        })
      })
      expect(taskStates.setupPolicies).toBe('enabled')

      // Step 6: Debug - check what tasks and work items exist
      // REASONING: Diagnose why work item might not be found
      const debug = await t.run(async (ctx) => {
        const tasks = await ctx.db.query('tasquencerTasks').collect()
        const workItems = await ctx.db.query('tasquencerWorkItems').collect()
        return { tasks, workItems }
      })
      console.log('Tasks:', debug.tasks.map((t) => ({ name: t.name, state: t.state })))
      console.log('Work items:', debug.workItems.map((wi) => ({ name: wi.name, state: wi.state })))

      // Step 7: Get setupPolicies work item
      // REASONING: Need work item ID to start and complete it
      // Filter by name only (parent.workflowId doesn't work in filter, use post-filter)
      const setupWorkItem = await t.run(async (ctx) => {
        const allWorkItems = await ctx.db.query('tasquencerWorkItems').collect()
        return allWorkItems.find(
          (wi) => wi.name === 'setupPolicies' && wi.parent.workflowId === workflowId,
        )
      })
      expect(setupWorkItem).toBeDefined()
      expect(setupWorkItem?.state).toBe('initialized')

      // Step 7: Start setupPolicies work item (claim)
      // REASONING: User must claim work item before completing it
      await t.mutation(api.workflows.contracts.api.workflow.startWorkItem, {
        workItemId: setupWorkItem!._id,
        args: {
          name: 'setupPolicies',
        },
      })

      // Step 8: Complete setupPolicies work item
      // REASONING: Provides count of uploaded policies/examples
      await t.mutation(api.workflows.contracts.api.workflow.completeWorkItem, {
        workItemId: setupWorkItem!._id,
        args: {
          name: 'setupPolicies',
          payload: {
            policiesUploaded: 1,
            examplesUploaded: 0,
          },
        },
      })

      // Step 9: Verify setupPolicies completed and generateAgreement started
      // REASONING: generateAgreement auto-starts (has onInitialized auto-trigger)
      // Task moves disabled → enabled → started very quickly
      taskStates = await t.run(async (ctx) => {
        return await getWorkflowTaskStates(ctx.db, {
          workflowName: 'contractAgreement',
          workflowId,
        })
      })
      expect(taskStates.setupPolicies).toBe('completed')
      // generateAgreement is 'started' (not just 'enabled') due to auto-trigger
      expect(taskStates.generateAgreement).toBe('started')

      // Step 10: Wait for LLM generation action to complete
      // REASONING: generateAgreement's onStarted schedules LLM action
      // LLM action (mocked) calls storeGeneratedAgreement
      // storeGeneratedAgreement completes the work item
      await waitForFlush(t)

      // Verify agreement version was created by LLM callback
      const version1 = await t.run(async (ctx) => {
        const versions = await ctx.db
          .query('agreementVersions')
          .withIndex('by_agreement_id', (q) => q.eq('agreementId', agreement!._id))
          .collect()
        return versions[0]
      })
      expect(version1).toBeDefined()
      expect(version1?.versionNumber).toBe(1)
      expect(version1?.content).toContain('MASTER SERVICE AGREEMENT')
      expect(version1?.status).toBe('ready')

      // Step 11: Verify generateAgreement completed and uploadClientDraft enabled
      // REASONING: LLM callback completed work item, workflow advanced
      taskStates = await t.run(async (ctx) => {
        return await getWorkflowTaskStates(ctx.db, {
          workflowName: 'contractAgreement',
          workflowId,
        })
      })
      expect(taskStates.generateAgreement).toBe('completed')
      expect(taskStates.uploadClientDraft).toBe('enabled')

      // Verify agreement status updated
      const agreementAfterGen = await t.run(async (ctx) => {
        return await ctx.db.get(agreement!._id)
      })
      expect(agreementAfterGen?.status).toBe('pending_review')
      expect(agreementAfterGen?.currentVersionId).toBe(version1?._id)

      // Step 12: Complete uploadClientDraft work item
      // REASONING: User uploads client's version of agreement
      const uploadWorkItem = await t.run(async (ctx) => {
        const allWorkItems = await ctx.db.query('tasquencerWorkItems').collect()
        return allWorkItems.find(
          (wi) => wi.name === 'uploadClientDraft' && wi.parent.workflowId === workflowId,
        )
      })
      expect(uploadWorkItem).toBeDefined()

      // Start work item (claim)
      await t.mutation(api.workflows.contracts.api.workflow.startWorkItem, {
        workItemId: uploadWorkItem!._id,
        args: {
          name: 'uploadClientDraft',
        },
      })

      // Complete with client draft upload
      // REASONING: User provides client's draft text and optional notes
      await t.mutation(api.workflows.contracts.api.workflow.completeWorkItem, {
        workItemId: uploadWorkItem!._id,
        args: {
          name: 'uploadClientDraft',
          payload: {
            clientDraftStorageId: 'mock-file-id',
            clientDraftText: 'Client draft: Payment due in 60 days...',
            notes: 'Client sent their standard MSA',
          },
        },
      })

      // Step 13: Verify uploadClientDraft completed and runReview started
      // REASONING: runReview is auto-trigger system task (like generateAgreement)
      taskStates = await t.run(async (ctx) => {
        return await getWorkflowTaskStates(ctx.db, {
          workflowName: 'contractAgreement',
          workflowId,
        })
      })
      expect(taskStates.uploadClientDraft).toBe('completed')
      expect(taskStates.runReview).toBe('started')

      // Verify version 2 created (client draft)
      const version2 = await t.run(async (ctx) => {
        const versions = await ctx.db
          .query('agreementVersions')
          .withIndex('by_agreement_id', (q) => q.eq('agreementId', agreement!._id))
          .collect()
        return versions.find((v) => v.versionNumber === 2)
      })
      expect(version2).toBeDefined()
      expect(version2?.content).toContain('Client draft')
      expect(version2?.status).toBe('draft')

      // Step 14: Wait for runReview LLM action to complete
      // REASONING: runReview auto-starts and schedules LLM review action
      // Mocked LLM returns proposals, storeReviewProposals completes work item
      await waitForFlush(t)

      // Verify proposals were created by LLM callback
      const proposals = await t.run(async (ctx) => {
        return await ctx.db
          .query('reviewProposals')
          .withIndex('by_version_id', (q) => q.eq('versionId', version2!._id))
          .collect()
      })
      expect(proposals.length).toBeGreaterThan(0)
      // Mock returns 2 proposals (1 modification, 1 addition)
      expect(proposals).toHaveLength(2)
      expect(proposals[0].type).toBe('modification')
      expect(proposals[0].status).toBe('pending')
      expect(proposals[1].type).toBe('addition')

      // Step 15: Verify runReview completed and applyProposals enabled
      // REASONING: storeReviewProposals callback completes runReview work item
      taskStates = await t.run(async (ctx) => {
        return await getWorkflowTaskStates(ctx.db, {
          workflowName: 'contractAgreement',
          workflowId,
        })
      })
      expect(taskStates.runReview).toBe('completed')
      expect(taskStates.applyProposals).toBe('enabled')

      // Step 16: Complete applyProposals work item
      // REASONING: User reviews proposals and decides which to accept/reject
      const applyWorkItem = await t.run(async (ctx) => {
        const allWorkItems = await ctx.db.query('tasquencerWorkItems').collect()
        return allWorkItems.find(
          (wi) => wi.name === 'applyProposals' && wi.parent.workflowId === workflowId,
        )
      })
      expect(applyWorkItem).toBeDefined()

      // Start work item (claim)
      await t.mutation(api.workflows.contracts.api.workflow.startWorkItem, {
        workItemId: applyWorkItem!._id,
        args: {
          name: 'applyProposals',
        },
      })

      // Complete with proposal decisions
      // REASONING: Accept first proposal, reject second, approve agreement
      await t.mutation(api.workflows.contracts.api.workflow.completeWorkItem, {
        workItemId: applyWorkItem!._id,
        args: {
          name: 'applyProposals',
          payload: {
            acceptedProposalIds: [proposals[0]._id],
            rejectedProposalIds: [proposals[1]._id],
            finalStatus: 'approved',
          },
        },
      })

      // Step 17: Verify workflow completed
      // REASONING: Last task completes → workflow reaches end condition
      const finalWorkflow = await t.run(async (ctx) => {
        return await ctx.db.get(workflowId)
      })
      expect(finalWorkflow?.state).toBe('completed')

      // Step 18: Verify final agreement status
      // REASONING: Domain state should reflect user's decision
      const finalAgreement = await t.run(async (ctx) => {
        return await ctx.db.get(agreement!._id)
      })
      expect(finalAgreement?.status).toBe('approved')

      // Step 19: Verify proposal statuses updated
      // REASONING: Bulk update should have set accepted/rejected
      const updatedProposals = await t.run(async (ctx) => {
        return await ctx.db
          .query('reviewProposals')
          .withIndex('by_version_id', (q) => q.eq('versionId', version2!._id))
          .collect()
      })
      expect(updatedProposals[0].status).toBe('accepted')
      expect(updatedProposals[1].status).toBe('rejected')

      // Step 20: Verify all tasks completed
      // REASONING: Full workflow should show all tasks in 'completed' state
      const finalTaskStates = await t.run(async (ctx) => {
        return await getWorkflowTaskStates(ctx.db, {
          workflowName: 'contractAgreement',
          workflowId,
        })
      })
      expect(finalTaskStates.setupPolicies).toBe('completed')
      expect(finalTaskStates.generateAgreement).toBe('completed')
      expect(finalTaskStates.uploadClientDraft).toBe('completed')
      expect(finalTaskStates.runReview).toBe('completed')
      expect(finalTaskStates.applyProposals).toBe('completed')

      // Cleanup
      safeAuthSpy.mockRestore()
      authSpy.mockRestore()
    })
  })

  describe('Authorization', () => {
    it('unauthorized user cannot see work items in queue', async () => {
      /**
       * REASONING FOR THIS TEST:
       * - Verifies scope-based authorization works
       * - User without contracts:staff scope gets empty work queue
       * - Ensures work items are properly filtered by scopes
       */
      const t = setup()

      // Setup authorization
      await setupContractsAuthorization(t)

      // Create workflow with work items
      // REASONING: Initialize workflow to create work items
      await t.mutation(
        api.workflows.contracts.api.workflow.initializeRootWorkflow,
        {
          payload: {
            title: 'Test Agreement',
            clientName: 'Test Client',
            agreementType: 'msa',
          },
        },
      )

      await waitForFlush(t)

      // Create user WITHOUT any contracts scopes/groups
      // REASONING: This user should NOT see any contracts work items
      const unauthorizedUserId = await createUser(t)

      const mockAuthUser = makeMockAuthUser(unauthorizedUserId)
      vi.spyOn(authComponent, 'safeGetAuthUser').mockResolvedValue(mockAuthUser)
      vi.spyOn(authComponent, 'getAuthUser').mockResolvedValue(mockAuthUser)

      // Try to get work queue
      // REASONING: Should throw or return empty (user lacks contracts:staff scope)
      const workQueue = await t.query(
        api.workflows.contracts.api.workItems.getContractsWorkQueue,
        {},
      ).catch((error) => {
        // Expect an authorization error
        return { error: error.message }
      })

      // Should get authorization error or empty array
      if ('error' in workQueue) {
        expect(workQueue.error).toContain('does not have scope')
      } else {
        expect(workQueue).toEqual([])
      }
    })
  })
})

