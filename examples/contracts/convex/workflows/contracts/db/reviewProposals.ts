import type { DatabaseReader, DatabaseWriter } from '../../../_generated/server'
import type { Doc, Id } from '../../../_generated/dataModel'

/**
 * Insert a new review proposal
 */
export async function insertReviewProposal(
  db: DatabaseWriter,
  proposal: Omit<Doc<'reviewProposals'>, '_id' | '_creationTime'>,
): Promise<Id<'reviewProposals'>> {
  return await db.insert('reviewProposals', proposal)
}

/**
 * Get review proposal by ID
 */
export async function getProposalById(
  db: DatabaseReader,
  proposalId: Id<'reviewProposals'>,
): Promise<Doc<'reviewProposals'> | null> {
  return await db.get(proposalId)
}

/**
 * List proposals for a specific version, optionally filtered by status
 */
export async function listProposalsForVersion(
  db: DatabaseReader,
  versionId: Id<'agreementVersions'>,
  status?: Doc<'reviewProposals'>['status'],
): Promise<Doc<'reviewProposals'>[]> {
  const proposals = await db
    .query('reviewProposals')
    .withIndex('by_version_id', (q) => q.eq('versionId', versionId))
    .collect()

  // Filter by status if specified
  if (status) {
    return proposals.filter((p) => p.status === status)
  }

  return proposals
}

/**
 * List proposals for a specific work item
 */
export async function listProposalsForWorkItem(
  db: DatabaseReader,
  workItemId: Id<'tasquencerWorkItems'>,
): Promise<Doc<'reviewProposals'>[]> {
  return await db
    .query('reviewProposals')
    .withIndex('by_work_item_id', (q) => q.eq('workItemId', workItemId))
    .collect()
}

/**
 * Update proposal status (accept/reject)
 */
export async function updateProposalStatus(
  db: DatabaseWriter,
  proposalId: Id<'reviewProposals'>,
  status: Doc<'reviewProposals'>['status'],
): Promise<void> {
  await db.patch(proposalId, {
    status,
    reviewedAt: Date.now(),
  })
}

/**
 * Bulk update proposal statuses (for batch accept/reject)
 */
export async function bulkUpdateProposalStatuses(
  db: DatabaseWriter,
  proposalIds: Id<'reviewProposals'>[],
  status: Doc<'reviewProposals'>['status'],
): Promise<void> {
  const reviewedAt = Date.now()

  await Promise.all(
    proposalIds.map((id) =>
      db.patch(id, {
        status,
        reviewedAt,
      }),
    ),
  )
}
