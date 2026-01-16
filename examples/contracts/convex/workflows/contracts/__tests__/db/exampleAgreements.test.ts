import { expect, test, describe } from 'vitest'
import { setup } from '../../../../__tests__/helpers.test'
import {
  insertExampleAgreement,
  getExampleAgreementById,
  listActiveExampleAgreements,
  updateExampleAgreement,
  deactivateExampleAgreement,
} from '../../db/exampleAgreements'

describe('Example Agreements domain functions', () => {
  describe('insertExampleAgreement', () => {
    test('should create example agreement with correct data', async () => {
      const t = setup()

      const exampleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Example MSA content'], { type: 'text/plain' }),
        )

        return await insertExampleAgreement(ctx.db, {
          title: 'Standard MSA Template',
          description: 'Template for Master Service Agreements',
          fileStorageId: fileId,
          extractedText: 'This Master Service Agreement...',
          category: 'msa',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      const example = await t.run(async (ctx) => {
        return await ctx.db.get(exampleId)
      })

      expect(example).toBeDefined()
      expect(example?.title).toBe('Standard MSA Template')
      expect(example?.category).toBe('msa')
      expect(example?.isActive).toBe(true)
    })
  })

  describe('getExampleAgreementById', () => {
    test('should retrieve example agreement by ID', async () => {
      const t = setup()

      const exampleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Example content'], { type: 'text/plain' }),
        )

        return await insertExampleAgreement(ctx.db, {
          title: 'Test Example',
          fileStorageId: fileId,
          extractedText: 'Example text',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      const example = await t.run(async (ctx) => {
        return await getExampleAgreementById(ctx.db, exampleId)
      })

      expect(example).toBeDefined()
      expect(example?._id).toBe(exampleId)
    })

    test('should return null for non-existent ID', async () => {
      const t = setup()

      const example = await t.run(async (ctx) => {
        return await getExampleAgreementById(ctx.db, 'nonexistent' as any)
      })

      expect(example).toBeNull()
    })
  })

  describe('listActiveExampleAgreements', () => {
    test('should list only active example agreements', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const fileId1 = await ctx.storage.store(
          new Blob(['Active example'], { type: 'text/plain' }),
        )
        const fileId2 = await ctx.storage.store(
          new Blob(['Inactive example'], { type: 'text/plain' }),
        )

        await insertExampleAgreement(ctx.db, {
          title: 'Active Example',
          fileStorageId: fileId1,
          extractedText: 'Active content',
          isActive: true,
          uploadedAt: Date.now(),
        })

        await insertExampleAgreement(ctx.db, {
          title: 'Inactive Example',
          fileStorageId: fileId2,
          extractedText: 'Inactive content',
          isActive: false,
          uploadedAt: Date.now(),
        })
      })

      const activeExamples = await t.run(async (ctx) => {
        return await listActiveExampleAgreements(ctx.db)
      })

      expect(activeExamples).toHaveLength(1)
      expect(activeExamples[0].title).toBe('Active Example')
      expect(activeExamples[0].isActive).toBe(true)
    })

    test('should filter by category', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const fileId1 = await ctx.storage.store(
          new Blob(['MSA example'], { type: 'text/plain' }),
        )
        const fileId2 = await ctx.storage.store(
          new Blob(['SOW example'], { type: 'text/plain' }),
        )

        await insertExampleAgreement(ctx.db, {
          title: 'MSA Example',
          fileStorageId: fileId1,
          extractedText: 'MSA template...',
          category: 'msa',
          isActive: true,
          uploadedAt: Date.now(),
        })

        await insertExampleAgreement(ctx.db, {
          title: 'SOW Example',
          fileStorageId: fileId2,
          extractedText: 'SOW template...',
          category: 'sow',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      const msaExamples = await t.run(async (ctx) => {
        return await listActiveExampleAgreements(ctx.db, 'msa')
      })

      expect(msaExamples).toHaveLength(1)
      expect(msaExamples[0].category).toBe('msa')
    })
  })

  describe('updateExampleAgreement', () => {
    test('should update example agreement fields', async () => {
      const t = setup()

      const exampleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Example content'], { type: 'text/plain' }),
        )

        return await insertExampleAgreement(ctx.db, {
          title: 'Original Title',
          fileStorageId: fileId,
          extractedText: 'Original text',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await updateExampleAgreement(ctx.db, exampleId, {
          title: 'Updated Title',
          description: 'New description',
        })
      })

      const example = await t.run(async (ctx) => {
        return await ctx.db.get(exampleId)
      })

      expect(example?.title).toBe('Updated Title')
      expect(example?.description).toBe('New description')
    })
  })

  describe('deactivateExampleAgreement', () => {
    test('should set isActive to false', async () => {
      const t = setup()

      const exampleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Example content'], { type: 'text/plain' }),
        )

        return await insertExampleAgreement(ctx.db, {
          title: 'Example to Deactivate',
          fileStorageId: fileId,
          extractedText: 'Example text',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await deactivateExampleAgreement(ctx.db, exampleId)
      })

      const example = await t.run(async (ctx) => {
        return await ctx.db.get(exampleId)
      })

      expect(example?.isActive).toBe(false)
    })
  })
})
