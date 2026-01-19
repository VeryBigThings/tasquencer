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
  bulkUpdateProposalStatuses,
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

      // Update the latest version status to reflect approval
      const latestVersion = await getLatestVersionForAgreement(
        mutationCtx.db,
        agreement._id,
      )
      if (latestVersion) {
        await updateVersionStatus(mutationCtx.db, latestVersion._id, 'ready')
      }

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
