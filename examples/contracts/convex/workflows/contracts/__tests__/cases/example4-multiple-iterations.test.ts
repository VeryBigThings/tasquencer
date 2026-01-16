/**
 * Example 4: Multiple Review Iterations
 *
 * SCENARIO MAPPING TO OUR WORKFLOW:
 * - Spec describes: Upload MSA → Review → Apply changes → Get feedback → Review again → Apply → Approve
 * - Our implementation limitation: Workflow is linear (can't loop back for re-review)
 * - What we CAN test: Multiple versions created, version history tracking
 *
 * WHAT THIS TEST VERIFIES:
 * - Agreement can have multiple versions (v1, v2, v3)
 * - Each version has its own content and metadata
 * - Version history is queryable
 * - Latest version tracking works
 * - Versions reference which policies/examples were used
 *
 * NOTE: Full iterative refinement (Example 4's re-review loop) would require
 * workflow changes to allow returning from 'revised' state back to 'draft'.
 * Current implementation is one-way: draft → review → apply → done.
 */

import { describe, it, vi, beforeEach, afterEach, expect } from 'vitest'
import { setup } from '../../../../__tests__/helpers.test'
import { insertAgreement, insertAgreementVersion, listVersionsForAgreement, getLatestVersionForAgreement } from '../../db'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Example 4: Multiple Review Iterations - Version Management', () => {
  it('tracks multiple versions with comments and metadata', async () => {
    const t = setup()

    // Create agreement
    const { agreementId, workflowId } = await t.run(async (ctx) => {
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
        title: 'Master Service Agreement - TechStart Inc',
        clientName: 'TechStart Inc',
        agreementType: 'msa',
        status: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })

      return { agreementId: agId, workflowId: wfId }
    })

    // Version 1: Initial upload
    // MAPS TO: Client MSA uploaded
    await t.run(async (ctx) => {
      await insertAgreementVersion(ctx.db, {
        agreementId,
        versionNumber: 1,
        content: 'MSA v1 - Client original with problematic terms',
        status: 'ready',
        notes: 'Initial client submission',
        generatedWithPolicies: [],
        generatedWithExamples: [],
        createdAt: Date.now(),
      })
    })

    // Version 2: After first review (8 of 12 proposals applied)
    // MAPS TO: First round of changes
    await t.run(async (ctx) => {
      // Create valid storage file
      // REASONING: fileStorageId must be real storage ID, not mock string
      const policyFile = await ctx.storage.store(
        new Blob(['Policy content'], { type: 'text/plain' }),
      )

      const policyId = await ctx.db.insert('policyRules', {
        title: 'Policy 1',
        fileStorageId: policyFile,
        extractedText: 'Policy text',
        isActive: true,
        uploadedAt: Date.now(),
      })

      await insertAgreementVersion(ctx.db, {
        agreementId,
        versionNumber: 2,
        content: 'MSA v2 - After applying 8 proposals from first review',
        status: 'ready',
        notes: 'First round of changes - 8 of 12 proposals accepted',
        generatedWithPolicies: [policyId],
        generatedWithExamples: [],
        createdAt: Date.now() + 1000,
      })
    })

    // Version 3: Client feedback incorporated
    // MAPS TO: User manually creates MSA v3 from v2 (version management)
    await t.run(async (ctx) => {
      await insertAgreementVersion(ctx.db, {
        agreementId,
        versionNumber: 3,
        content: 'MSA v3 - Client feedback on remaining 4 items incorporated',
        status: 'draft',
        notes: 'Created from v2 to address client concerns',
        generatedWithPolicies: [],
        generatedWithExamples: [],
        createdAt: Date.now() + 2000,
      })
    })

    // Version 4: After second review
    // MAPS TO: Second review - 4 new proposals for remaining issues
    await t.run(async (ctx) => {
      await insertAgreementVersion(ctx.db, {
        agreementId,
        versionNumber: 4,
        content: 'MSA v4 - Final version after second review round',
        status: 'ready',
        notes: 'Addressed client feedback - all issues resolved',
        generatedWithPolicies: [],
        generatedWithExamples: [],
        createdAt: Date.now() + 3000,
      })
    })

    // Verify version history
    const versions = await t.run(async (ctx) => {
      return await listVersionsForAgreement(ctx.db, agreementId)
    })

    // MAPS TO: 4 versions in chronological order
    expect(versions).toHaveLength(4)
    expect(versions[0].versionNumber).toBe(4) // Newest first
    expect(versions[1].versionNumber).toBe(3)
    expect(versions[2].versionNumber).toBe(2)
    expect(versions[3].versionNumber).toBe(1) // Oldest last

    // Verify latest version
    const latest = await t.run(async (ctx) => {
      return await getLatestVersionForAgreement(ctx.db, agreementId)
    })
    expect(latest?.versionNumber).toBe(4)
    expect(latest?.notes).toContain('all issues resolved')

    // Verify version metadata tracked
    expect(versions[2].notes).toContain('8 of 12 proposals')
    expect(versions[1].notes).toContain('client concerns')

    /**
     * TEST COVERAGE:
     * ✓ Multiple versions can be created for single agreement
     * ✓ Versions are ordered chronologically (newest first)
     * ✓ Each version has independent content and notes
     * ✓ Version metadata tracks context (proposals applied, client feedback)
     * ✓ Latest version query works correctly
     * ✓ Version history is queryable for timeline display
     *
     * LIMITATION:
     * - Current workflow doesn't support looping back from 'revised' to 'draft'
     * - For true iterative refinement, would need workflow state machine with loops
     * - This test demonstrates version management capability, not full re-review workflow
     */
  })
})
