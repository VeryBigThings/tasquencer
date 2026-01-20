import { Builder } from '../../../tasquencer'
import { authService } from '../../../authorization'
import { z } from 'zod'
import { zid } from 'convex-helpers/server/zod4'
import { startAndClaimWorkItem } from './helpers'
import { initializeContractsWorkItemAuth } from './helpersAuth'
import {
  getAgreementByWorkflowId,
  getLatestVersionForAgreement,
  updateAgreementStatus,
  updateVersionStatus,
  updateAgreementCurrentVersion,
  insertAgreementVersion,
  bulkUpdateProposalStatuses,
  getProposalById,
} from '../db'
import invariant from 'tiny-invariant'

// Authorization policy for applying proposals
const reviewWritePolicy = authService.policies.requireScope('contracts:review:write')

// Work item actions
const applyProposalsActions = authService.builders.workItemActions
  .start(z.never(), reviewWritePolicy, async ({ mutationCtx, workItem }) => {
    await startAndClaimWorkItem(mutationCtx, workItem)
  })
  .complete(
    z.object({
      acceptedProposalIds: z.array(zid('reviewProposals')),
      rejectedProposalIds: z.array(zid('reviewProposals')),
      finalStatus: z.enum(['approved', 'rejected']),
    }),
    reviewWritePolicy,
    async ({ mutationCtx, workItem, parent }, payload) => {
      // Get agreement
      const agreement = await getAgreementByWorkflowId(
        mutationCtx.db,
        parent.workflow.id,
      )
      invariant(agreement, 'AGREEMENT_NOT_FOUND')

      // Get latest version (v2 - client draft)
      const latestVersion = await getLatestVersionForAgreement(
        mutationCtx.db,
        agreement._id,
      )
      invariant(latestVersion, 'NO_VERSION_TO_APPLY_PROPOSALS')

      // Update proposal statuses
      if (payload.acceptedProposalIds.length > 0) {
        await bulkUpdateProposalStatuses(
          mutationCtx.db,
          payload.acceptedProposalIds,
          'accepted',
        )
      }

      if (payload.rejectedProposalIds.length > 0) {
        await bulkUpdateProposalStatuses(
          mutationCtx.db,
          payload.rejectedProposalIds,
          'rejected',
        )
      }

      // Apply accepted proposals to create new version content
      // Start with the latest version content (v2 - client draft)
      let finalContent = latestVersion.content

      // Apply each accepted proposal to the text
      const acceptedProposals = await Promise.all(
        payload.acceptedProposalIds.map((id) => getProposalById(mutationCtx.db, id)),
      )

      console.log('[applyProposals] Applying', acceptedProposals.length, 'accepted proposals')

      // Actually apply the text transformations
      acceptedProposals.forEach((proposal) => {
        if (!proposal) return

        console.log('[applyProposals] Applying:', proposal.type, 'in section:', proposal.section)

        if (proposal.type === 'modification' && proposal.originalText && proposal.proposedText) {
          // Replace originalText with proposedText
          const beforeLength = finalContent.length
          finalContent = finalContent.replace(proposal.originalText, proposal.proposedText)
          const afterLength = finalContent.length

          if (beforeLength === afterLength) {
            console.warn('[applyProposals] WARNING: Original text not found, replacement did not occur')
            console.warn('[applyProposals] Looking for:', proposal.originalText.substring(0, 100))
          } else {
            console.log('[applyProposals] ✓ Modified section:', proposal.section)
          }
        } else if (proposal.type === 'addition' && proposal.proposedText) {
          // Append the addition (simple approach - add at end of document)
          finalContent += `\n\n${proposal.section}\n${proposal.proposedText}`
          console.log('[applyProposals] ✓ Added section:', proposal.section)
        } else if (proposal.type === 'deletion' && proposal.originalText) {
          // Remove the deleted text
          finalContent = finalContent.replace(proposal.originalText, '')
          console.log('[applyProposals] ✓ Deleted from section:', proposal.section)
        }
      })

      console.log('[applyProposals] Final content length after applying changes:', finalContent.length)

      // Create new version (v3) with applied changes
      const nextVersionNumber = latestVersion.versionNumber + 1
      const newVersionId = await insertAgreementVersion(mutationCtx.db, {
        agreementId: agreement._id,
        versionNumber: nextVersionNumber,
        content: finalContent,
        status: 'ready',
        generatedWithPolicies: latestVersion.generatedWithPolicies,
        generatedWithExamples: latestVersion.generatedWithExamples,
        notes: `Applied ${payload.acceptedProposalIds.length} proposals, rejected ${payload.rejectedProposalIds.length}`,
        createdAt: Date.now(),
      })

      console.log('[applyProposals] Created new version:', nextVersionNumber, 'with applied changes')

      // Mark v2 as archived (no longer current)
      await updateVersionStatus(mutationCtx.db, latestVersion._id, 'archived')

      // Update agreement to point to new version (v3)
      await updateAgreementCurrentVersion(mutationCtx.db, agreement._id, newVersionId)

      // Update agreement final status
      await updateAgreementStatus(mutationCtx.db, agreement._id, payload.finalStatus)

      await workItem.complete()
    },
  )

// Create the work item
export const applyProposalsWorkItem = Builder.workItem('applyProposals').withActions(
  applyProposalsActions.build(),
)

// Create the task with initialization
export const applyProposalsTask = Builder.task(applyProposalsWorkItem).withActivities({
  onEnabled: async ({ workItem, mutationCtx, parent }) => {
    try {
      console.log('[applyProposals] Task enabled, initializing...')

      // Get agreement from parent workflow
      const agreement = await getAgreementByWorkflowId(
        mutationCtx.db,
        parent.workflow.id,
      )
      invariant(agreement, 'AGREEMENT_NOT_FOUND')

      console.log('[applyProposals] Agreement found:', agreement._id, agreement.title)

      // Get latest version (should have proposals)
      const latestVersion = await getLatestVersionForAgreement(
        mutationCtx.db,
        agreement._id,
      )
      invariant(latestVersion, 'NO_VERSION_FOUND')

      console.log('[applyProposals] Latest version found:', latestVersion._id, 'v' + latestVersion.versionNumber)

      // Initialize work item
      const workItemId = await workItem.initialize()
      console.log('[applyProposals] Work item initialized:', workItemId)

      // Initialize work item metadata with authorization
      await initializeContractsWorkItemAuth(mutationCtx, workItemId, {
        scope: 'contracts:review:write',
        agreementId: agreement._id,
        payload: {
          type: 'applyProposals',
          taskName: 'Apply Review Proposals',
          priority: 'urgent',
          versionId: latestVersion._id,
        },
      })

      console.log('[applyProposals] Metadata initialized successfully with versionId:', latestVersion._id)
    } catch (error) {
      console.error('[applyProposals] ERROR in onEnabled:', error)
      console.error('[applyProposals] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      throw error
    }
  },
})
