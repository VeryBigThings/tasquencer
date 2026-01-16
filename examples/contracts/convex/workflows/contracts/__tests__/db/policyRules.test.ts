import { expect, test, describe } from 'vitest'
import { setup } from '../../../../__tests__/helpers.test'
import {
  insertPolicyRule,
  getPolicyRuleById,
  listActivePolicyRules,
  updatePolicyRule,
  deactivatePolicyRule,
} from '../../db/policyRules'

describe('Policy Rules domain functions', () => {
  describe('insertPolicyRule', () => {
    test('should create policy rule with correct data', async () => {
      const t = setup()

      const ruleId = await t.run(async (ctx) => {
        // Create a mock file storage ID
        const fileId = await ctx.storage.store(
          new Blob(['Policy rule content'], { type: 'text/plain' }),
        )

        return await insertPolicyRule(ctx.db, {
          title: 'Payment Terms Policy',
          description: 'Standard payment terms and conditions',
          fileStorageId: fileId,
          extractedText: 'All invoices must be paid within 30 days...',
          category: 'payment_terms',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      const rule = await t.run(async (ctx) => {
        return await ctx.db.get(ruleId)
      })

      expect(rule).toBeDefined()
      expect(rule?.title).toBe('Payment Terms Policy')
      expect(rule?.category).toBe('payment_terms')
      expect(rule?.isActive).toBe(true)
    })
  })

  describe('getPolicyRuleById', () => {
    test('should retrieve policy rule by ID', async () => {
      const t = setup()

      const ruleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Policy content'], { type: 'text/plain' }),
        )

        return await insertPolicyRule(ctx.db, {
          title: 'Test Policy',
          fileStorageId: fileId,
          extractedText: 'Policy text',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      const rule = await t.run(async (ctx) => {
        return await getPolicyRuleById(ctx.db, ruleId)
      })

      expect(rule).toBeDefined()
      expect(rule?._id).toBe(ruleId)
    })

    test('should return null for non-existent ID', async () => {
      const t = setup()

      const rule = await t.run(async (ctx) => {
        return await getPolicyRuleById(ctx.db, 'nonexistent' as any)
      })

      expect(rule).toBeNull()
    })
  })

  describe('listActivePolicyRules', () => {
    test('should list only active policy rules', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const fileId1 = await ctx.storage.store(
          new Blob(['Active policy'], { type: 'text/plain' }),
        )
        const fileId2 = await ctx.storage.store(
          new Blob(['Inactive policy'], { type: 'text/plain' }),
        )

        await insertPolicyRule(ctx.db, {
          title: 'Active Policy',
          fileStorageId: fileId1,
          extractedText: 'Active policy text',
          isActive: true,
          uploadedAt: Date.now(),
        })

        await insertPolicyRule(ctx.db, {
          title: 'Inactive Policy',
          fileStorageId: fileId2,
          extractedText: 'Inactive policy text',
          isActive: false,
          uploadedAt: Date.now(),
        })
      })

      const activeRules = await t.run(async (ctx) => {
        return await listActivePolicyRules(ctx.db)
      })

      expect(activeRules).toHaveLength(1)
      expect(activeRules[0].title).toBe('Active Policy')
      expect(activeRules[0].isActive).toBe(true)
    })

    test('should filter by category', async () => {
      const t = setup()

      await t.run(async (ctx) => {
        const fileId1 = await ctx.storage.store(
          new Blob(['Payment policy'], { type: 'text/plain' }),
        )
        const fileId2 = await ctx.storage.store(
          new Blob(['Liability policy'], { type: 'text/plain' }),
        )

        await insertPolicyRule(ctx.db, {
          title: 'Payment Policy',
          fileStorageId: fileId1,
          extractedText: 'Payment terms...',
          category: 'payment_terms',
          isActive: true,
          uploadedAt: Date.now(),
        })

        await insertPolicyRule(ctx.db, {
          title: 'Liability Policy',
          fileStorageId: fileId2,
          extractedText: 'Liability caps...',
          category: 'liability',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      const paymentRules = await t.run(async (ctx) => {
        return await listActivePolicyRules(ctx.db, 'payment_terms')
      })

      expect(paymentRules).toHaveLength(1)
      expect(paymentRules[0].category).toBe('payment_terms')
    })
  })

  describe('updatePolicyRule', () => {
    test('should update policy rule fields', async () => {
      const t = setup()

      const ruleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Policy content'], { type: 'text/plain' }),
        )

        return await insertPolicyRule(ctx.db, {
          title: 'Original Title',
          fileStorageId: fileId,
          extractedText: 'Original text',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await updatePolicyRule(ctx.db, ruleId, {
          title: 'Updated Title',
          description: 'New description',
        })
      })

      const rule = await t.run(async (ctx) => {
        return await ctx.db.get(ruleId)
      })

      expect(rule?.title).toBe('Updated Title')
      expect(rule?.description).toBe('New description')
    })
  })

  describe('deactivatePolicyRule', () => {
    test('should set isActive to false', async () => {
      const t = setup()

      const ruleId = await t.run(async (ctx) => {
        const fileId = await ctx.storage.store(
          new Blob(['Policy content'], { type: 'text/plain' }),
        )

        return await insertPolicyRule(ctx.db, {
          title: 'Policy to Deactivate',
          fileStorageId: fileId,
          extractedText: 'Policy text',
          isActive: true,
          uploadedAt: Date.now(),
        })
      })

      await t.run(async (ctx) => {
        await deactivatePolicyRule(ctx.db, ruleId)
      })

      const rule = await t.run(async (ctx) => {
        return await ctx.db.get(ruleId)
      })

      expect(rule?.isActive).toBe(false)
    })
  })
})
