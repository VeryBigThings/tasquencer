import { expect, test, describe } from 'vitest'
import { setup } from '../../../../__tests__/helpers.test'
import { insertAgreement } from '../../db/agreements'
import { insertAgreementVersion } from '../../db/agreementVersions'
import {
  insertReviewProposal,
  getProposalById,
  listProposalsForVersion,
  listProposalsForWorkItem,
  updateProposalStatus,
  bulkUpdateProposalStatuses,
} from '../../db/reviewProposals'

describe('Review Proposals domain functions', () => {
  describe('insertReviewProposal', () => {
    test('should create review proposal with correct data', async () => {
      const t = setup()

      const { agreementId, versionId, proposalId } = await t.run(
        async (ctx) => {
          const wfId = await ctx.db.insert('tasquencerWorkflows', {
            name: 'contractAgreement',
            path: ['contractAgreement'],
            versionName: 'v1',
            state: 'initialized',
            executionMode: 'normal',
            realizedPath: [],
          })

          const agId = await insertAgreement(ctx.db, {
            workflowId: wfId,
            title: 'Test Agreement',
            clientName: 'Test Client',
            agreementType: 'msa',
            status: 'in_review',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          })

          const vId = await insertAgreementVersion(ctx.db, {
            agreementId: agId,
            versionNumber: 1,
            content: 'Original agreement content',
            status: 'ready',
            generatedWithPolicies: [],
            generatedWithExamples: [],
            createdAt: Date.now(),
          })

          const pId = await insertReviewProposal(ctx.db, {
            agreementId: agId,
            versionId: vId,
            type: 'modification',
            section: 'Payment Terms',
            originalText: 'Payment due in 60 days',
            proposedText: 'Payment due in 30 days',
            rationale: 'Company policy requires 30-day payment terms',
            status: 'pending',
            createdAt: Date.now(),
          })

          return { agreementId: agId, versionId: vId, proposalId: pId }
        },
      )

      const proposal = await t.run(async (ctx) => {
        return await ctx.db.get(proposalId)
      })

      expect(proposal).toBeDefined()
      expect(proposal?.agreementId).toBe(agreementId)
      expect(proposal?.versionId).toBe(versionId)
      expect(proposal?.type).toBe('modification')
      expect(proposal?.status).toBe('pending')
      expect(proposal?.rationale).toBe(
        'Company policy requires 30-day payment terms',
      )
    })
  })

  describe('getProposalById', () => {
    test('should retrieve proposal by ID', async () => {
      const t = setup()

      const proposalId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const agId = await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'in_review',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        return await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'addition',
          section: 'Liability',
          proposedText: 'Liability cap of $1M',
          rationale: 'Standard liability protection',
          status: 'pending',
          createdAt: Date.now(),
        })
      })

      const proposal = await t.run(async (ctx) => {
        return await getProposalById(ctx.db, proposalId)
      })

      expect(proposal).toBeDefined()
      expect(proposal?._id).toBe(proposalId)
    })
  })

  describe('listProposalsForVersion', () => {
    test('should list all proposals for a version', async () => {
      const t = setup()

      const versionId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const agId = await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'in_review',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        // Create multiple proposals
        await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'modification',
          section: 'Payment',
          originalText: '60 days',
          proposedText: '30 days',
          rationale: 'Policy compliance',
          status: 'pending',
          createdAt: Date.now(),
        })

        await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'addition',
          section: 'Liability',
          proposedText: '$1M cap',
          rationale: 'Risk mitigation',
          status: 'accepted',
          createdAt: Date.now(),
        })

        return vId
      })

      const allProposals = await t.run(async (ctx) => {
        return await listProposalsForVersion(ctx.db, versionId)
      })

      expect(allProposals).toHaveLength(2)
    })

    test('should filter by status', async () => {
      const t = setup()

      const versionId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const agId = await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'in_review',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'modification',
          section: 'Section 1',
          proposedText: 'Change 1',
          rationale: 'Reason 1',
          status: 'pending',
          createdAt: Date.now(),
        })

        await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'addition',
          section: 'Section 2',
          proposedText: 'Change 2',
          rationale: 'Reason 2',
          status: 'accepted',
          createdAt: Date.now(),
        })

        return vId
      })

      const pendingProposals = await t.run(async (ctx) => {
        return await listProposalsForVersion(ctx.db, versionId, 'pending')
      })

      expect(pendingProposals).toHaveLength(1)
      expect(pendingProposals[0].status).toBe('pending')
    })
  })

  describe('updateProposalStatus', () => {
    test('should update proposal status and reviewedAt timestamp', async () => {
      const t = setup()

      const proposalId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const agId = await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'in_review',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        return await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'modification',
          section: 'Section 1',
          proposedText: 'Change',
          rationale: 'Reason',
          status: 'pending',
          createdAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await updateProposalStatus(ctx.db, proposalId, 'accepted')
      })

      const proposal = await t.run(async (ctx) => {
        return await ctx.db.get(proposalId)
      })

      expect(proposal?.status).toBe('accepted')
      expect(proposal?.reviewedAt).toBeDefined()
    })
  })

  describe('bulkUpdateProposalStatuses', () => {
    test('should update multiple proposals at once', async () => {
      const t = setup()

      const { proposal1Id, proposal2Id } = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const agId = await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'in_review',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        const p1Id = await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'modification',
          section: 'Section 1',
          proposedText: 'Change 1',
          rationale: 'Reason 1',
          status: 'pending',
          createdAt: Date.now(),
        })

        const p2Id = await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          type: 'addition',
          section: 'Section 2',
          proposedText: 'Change 2',
          rationale: 'Reason 2',
          status: 'pending',
          createdAt: Date.now(),
        })

        return { proposal1Id: p1Id, proposal2Id: p2Id }
      })

      await t.run(async (ctx) => {
        await bulkUpdateProposalStatuses(
          ctx.db,
          [proposal1Id, proposal2Id],
          'accepted',
        )
      })

      const proposal1 = await t.run(async (ctx) => {
        return await ctx.db.get(proposal1Id)
      })

      const proposal2 = await t.run(async (ctx) => {
        return await ctx.db.get(proposal2Id)
      })

      expect(proposal1?.status).toBe('accepted')
      expect(proposal2?.status).toBe('accepted')
      expect(proposal1?.reviewedAt).toBeDefined()
      expect(proposal2?.reviewedAt).toBeDefined()
    })
  })

  describe('listProposalsForWorkItem', () => {
    test('should list proposals linked to a work item', async () => {
      const t = setup()

      const workItemId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const agId = await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'in_review',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        const wiId = await ctx.db.insert('tasquencerWorkItems', {
          name: 'reviewClientDraft',
          path: ['contractAgreement', 'reviewClientDraft'],
          versionName: 'v1',
          state: 'started',
          realizedPath: ['contractAgreement', 'reviewClientDraft'],
          parent: {
            workflowId: wfId,
            taskName: 'reviewClientDraft',
            taskGeneration: 0,
          },
        })

        // Create proposals linked to this work item
        await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          workItemId: wiId,
          type: 'modification',
          section: 'Section 1',
          proposedText: 'Change 1',
          rationale: 'Reason 1',
          status: 'pending',
          createdAt: Date.now(),
        })

        await insertReviewProposal(ctx.db, {
          agreementId: agId,
          versionId: vId,
          workItemId: wiId,
          type: 'addition',
          section: 'Section 2',
          proposedText: 'Change 2',
          rationale: 'Reason 2',
          status: 'pending',
          createdAt: Date.now(),
        })

        return wiId
      })

      const proposals = await t.run(async (ctx) => {
        return await listProposalsForWorkItem(ctx.db, workItemId)
      })

      expect(proposals).toHaveLength(2)
      expect(proposals.every((p) => p.workItemId === workItemId)).toBe(true)
    })
  })
})
