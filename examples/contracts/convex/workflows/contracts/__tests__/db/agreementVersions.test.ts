import { expect, test, describe } from 'vitest'
import { setup } from '../../../../__tests__/helpers.test'
import { insertAgreement } from '../../db/agreements'
import {
  insertAgreementVersion,
  getVersionById,
  listVersionsForAgreement,
  getLatestVersionForAgreement,
  updateVersionContent,
  updateVersionStatus,
  archiveVersion,
} from '../../db/agreementVersions'

describe('Agreement Version domain functions', () => {
  describe('insertAgreementVersion', () => {
    test('should create version with correct data', async () => {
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

        const vId = await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'This is the first version of the agreement.',
          status: 'draft',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        return { agreementId: agId, versionId: vId }
      })

      const version = await t.run(async (ctx) => {
        return await ctx.db.get(versionId)
      })

      expect(version).toBeDefined()
      expect(version?.agreementId).toBe(agreementId)
      expect(version?.versionNumber).toBe(1)
      expect(version?.content).toBe('This is the first version of the agreement.')
      expect(version?.status).toBe('draft')
    })
  })

  describe('getVersionById', () => {
    test('should retrieve version by ID', async () => {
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
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        return await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Version content',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })
      })

      const version = await t.run(async (ctx) => {
        return await getVersionById(ctx.db, versionId)
      })

      expect(version).toBeDefined()
      expect(version?._id).toBe(versionId)
    })
  })

  describe('listVersionsForAgreement', () => {
    test('should list all versions for an agreement in descending order', async () => {
      const t = setup()

      await t.run(async (ctx) => {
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

        // Create multiple versions
        await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Version 1',
          status: 'archived',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 2,
          content: 'Version 2',
          status: 'archived',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 3,
          content: 'Version 3',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        return agId
      })

      const versions = await t.run(async (ctx) => {
        const agreements = await ctx.db.query('agreements').collect()
        const agId = agreements[0]._id
        return await listVersionsForAgreement(ctx.db, agId)
      })

      expect(versions).toHaveLength(3)
      // Should be sorted by version number descending
      expect(versions[0].versionNumber).toBe(3)
      expect(versions[1].versionNumber).toBe(2)
      expect(versions[2].versionNumber).toBe(1)
    })
  })

  describe('getLatestVersionForAgreement', () => {
    test('should return the highest version number', async () => {
      const t = setup()

      await t.run(async (ctx) => {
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

        await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Version 1',
          status: 'archived',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })

        await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 2,
          content: 'Version 2',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })
      })

      const { latestVersion } = await t.run(async (ctx) => {
        const agreements = await ctx.db.query('agreements').collect()
        const latest = await getLatestVersionForAgreement(ctx.db, agreements[0]._id)
        return { latestVersion: latest }
      })

      expect(latestVersion).toBeDefined()
      expect(latestVersion?.versionNumber).toBe(2)
      expect(latestVersion?.content).toBe('Version 2')
    })

    test('should return null when no versions exist', async () => {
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

      const latestVersion = await t.run(async (ctx) => {
        return await getLatestVersionForAgreement(ctx.db, agreementId)
      })

      expect(latestVersion).toBeNull()
    })
  })

  describe('updateVersionContent', () => {
    test('should update version content', async () => {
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
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        return await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Original content',
          status: 'draft',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await updateVersionContent(ctx.db, versionId, 'Updated content')
      })

      const version = await t.run(async (ctx) => {
        return await ctx.db.get(versionId)
      })

      expect(version?.content).toBe('Updated content')
    })
  })

  describe('updateVersionStatus', () => {
    test('should update version status', async () => {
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
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        return await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Version content',
          status: 'draft',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await updateVersionStatus(ctx.db, versionId, 'ready')
      })

      const version = await t.run(async (ctx) => {
        return await ctx.db.get(versionId)
      })

      expect(version?.status).toBe('ready')
    })
  })

  describe('archiveVersion', () => {
    test('should set status to archived', async () => {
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
          status: 'draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })

        return await insertAgreementVersion(ctx.db, {
          agreementId: agId,
          versionNumber: 1,
          content: 'Old version',
          status: 'ready',
          generatedWithPolicies: [],
          generatedWithExamples: [],
          createdAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await archiveVersion(ctx.db, versionId)
      })

      const version = await t.run(async (ctx) => {
        return await ctx.db.get(versionId)
      })

      expect(version?.status).toBe('archived')
    })
  })
})
