import { expect, test, describe } from 'vitest'
import { setup } from '../../../../__tests__/helpers.test'
import {
  insertAgreement,
  getAgreementById,
  getAgreementByWorkflowId,
  updateAgreementStatus,
  updateAgreementCurrentVersion,
  listAgreements,
} from '../../db/agreements'

describe('Agreement domain functions', () => {
  describe('insertAgreement', () => {
    test('should create agreement with correct data', async () => {
      const t = setup()

      const { workflowId, agreementId } = await t.run(async (ctx) => {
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
          title: 'Test MSA',
          clientName: 'ACME Corp',
          agreementType: 'msa',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        return { workflowId: wfId, agreementId: agId }
      })

      const agreement = await t.run(async (ctx) => {
        return await ctx.db.get(agreementId)
      })

      expect(agreement).toBeDefined()
      expect(agreement?.title).toBe('Test MSA')
      expect(agreement?.clientName).toBe('ACME Corp')
      expect(agreement?.agreementType).toBe('msa')
      expect(agreement?.status).toBe('draft')
      expect(agreement?.workflowId).toBe(workflowId)
    })
  })

  describe('getAgreementById', () => {
    test('should retrieve agreement by ID', async () => {
      const t = setup()

      const agreementId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        return await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'sow',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
      })

      const agreement = await t.run(async (ctx) => {
        return await getAgreementById(ctx.db, agreementId)
      })

      expect(agreement).toBeDefined()
      expect(agreement?._id).toBe(agreementId)
      expect(agreement?.title).toBe('Test Agreement')
    })

    test('should return null for non-existent ID', async () => {
      const t = setup()

      const agreement = await t.run(async (ctx) => {
        return await getAgreementById(
          ctx.db,
          'nonexistent' as any,
        )
      })

      expect(agreement).toBeNull()
    })
  })

  describe('getAgreementByWorkflowId', () => {
    test('should retrieve agreement by workflow ID', async () => {
      const t = setup()

      const { workflowId, agreementId } = await t.run(async (ctx) => {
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
          agreementType: 'nda',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        return { workflowId: wfId, agreementId: agId }
      })

      const agreement = await t.run(async (ctx) => {
        return await getAgreementByWorkflowId(ctx.db, workflowId)
      })

      expect(agreement).toBeDefined()
      expect(agreement?._id).toBe(agreementId)
      expect(agreement?.workflowId).toBe(workflowId)
    })

    test('should return null when agreement not found', async () => {
      const t = setup()

      const workflowId = await t.run(async (ctx) => {
        return await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })
      })

      const agreement = await t.run(async (ctx) => {
        return await getAgreementByWorkflowId(ctx.db, workflowId)
      })

      expect(agreement).toBeNull()
    })
  })

  describe('updateAgreementStatus', () => {
    test('should update agreement status', async () => {
      const t = setup()

      const agreementId = await t.run(async (ctx) => {
        const wfId = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        return await insertAgreement(ctx.db, {
          workflowId: wfId,
          title: 'Test Agreement',
          clientName: 'Test Client',
          agreementType: 'msa',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await updateAgreementStatus(ctx.db, agreementId, 'generating')
      })

      const agreement = await t.run(async (ctx) => {
        return await ctx.db.get(agreementId)
      })

      expect(agreement?.status).toBe('generating')
    })
  })

  describe('updateAgreementCurrentVersion', () => {
    test('should update current version reference', async () => {
      const t = setup()

      const { agreementId, versionId } = await t.run(async (ctx) => {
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
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        const vId = await ctx.db.insert('agreementVersions', {
          agreementId: agId,
          versionNumber: 1,
          content: 'Test content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        return { agreementId: agId, versionId: vId }
      })

      await t.run(async (ctx) => {
        await updateAgreementCurrentVersion(ctx.db, agreementId, versionId)
      })

      const agreement = await t.run(async (ctx) => {
        return await ctx.db.get(agreementId)
      })

      expect(agreement?.currentVersionId).toBe(versionId)
    })
  })

  describe('listAgreements', () => {
    test('should list all agreements', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const wfId1 = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const wfId2 = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        await insertAgreement(ctx.db, {
          workflowId: wfId1,
          title: 'Agreement 1',
          clientName: 'Client A',
          agreementType: 'msa',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        await insertAgreement(ctx.db, {
          workflowId: wfId2,
          title: 'Agreement 2',
          clientName: 'Client B',
          agreementType: 'sow',
          status: 'approved',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
      })

      const agreements = await t.run(async (ctx) => {
        return await listAgreements(ctx.db)
      })

      expect(agreements).toHaveLength(2)
    })

    test('should filter by status', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const wfId1 = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const wfId2 = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        await insertAgreement(ctx.db, {
          workflowId: wfId1,
          title: 'Draft Agreement',
          clientName: 'Client A',
          agreementType: 'msa',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        await insertAgreement(ctx.db, {
          workflowId: wfId2,
          title: 'Approved Agreement',
          clientName: 'Client B',
          agreementType: 'sow',
          status: 'approved',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
      })

      const draftAgreements = await t.run(async (ctx) => {
        return await listAgreements(ctx.db, { status: 'draft' })
      })

      expect(draftAgreements).toHaveLength(1)
      expect(draftAgreements[0].status).toBe('draft')
      expect(draftAgreements[0].title).toBe('Draft Agreement')
    })

    test('should filter by client name', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const wfId1 = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        const wfId2 = await ctx.db.insert('tasquencerWorkflows', {
          name: 'contractAgreement',
          path: ['contractAgreement'],
          versionName: 'v1',
          state: 'initialized',
          executionMode: 'normal',
          realizedPath: [],
        })

        await insertAgreement(ctx.db, {
          workflowId: wfId1,
          title: 'Agreement 1',
          clientName: 'ACME Corporation',
          agreementType: 'msa',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        await insertAgreement(ctx.db, {
          workflowId: wfId2,
          title: 'Agreement 2',
          clientName: 'Globex Industries',
          agreementType: 'sow',
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
      })

      const acmeAgreements = await t.run(async (ctx) => {
        return await listAgreements(ctx.db, { clientName: 'ACME' })
      })

      expect(acmeAgreements).toHaveLength(1)
      expect(acmeAgreements[0].clientName).toBe('ACME Corporation')
    })
  })
})
